import { BINANCE_PAIRS, type BinanceNetwork, type PairMarketStatus } from "@/lib/binance";
import { COMMODITY_MARKETS, FOREX_MARKETS, INDEX_MARKETS } from "@/lib/markets";

export interface LivePrice {
  symbol: string;
  price: number;
  change: number;
  volume?: number;
  quoteVolume?: number;
  high?: number;
  low?: number;
}

export type MarketCategory = "all" | "crypto" | "forex" | "commodities" | "indices";

export interface MarketDisplayItem {
  symbol: string;
  base: string;
  name: string;
  category: "crypto" | "forex" | "commodities" | "indices";
  network?: BinanceNetwork;
}

export const ALL_DISPLAY_PAIRS: MarketDisplayItem[] = [
  ...BINANCE_PAIRS.map((p) => ({ ...p, category: "crypto" as const })),
  ...FOREX_MARKETS.map((f) => ({
    symbol: f.symbol,
    base: f.base,
    name: f.name,
    category: "forex" as const,
  })),
  ...COMMODITY_MARKETS.map((c) => ({
    symbol: c.symbol,
    base: c.base,
    name: c.name,
    category: "commodities" as const,
  })),
  ...INDEX_MARKETS.map((i) => ({
    symbol: i.symbol,
    base: i.base,
    name: i.name,
    category: "indices" as const,
  })),
];

export const WATCH_GROUPS: Array<{
  id: string;
  label: string;
  category?: string;
  match: (p: MarketDisplayItem) => boolean;
}> = [
  {
    id: "majors",
    label: "PRINCIPALES CRIPTO",
    category: "crypto",
    match: (p) => p.category === "crypto" && ["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT"].includes(p.symbol),
  },
  {
    id: "solana",
    label: "SOLANA",
    category: "crypto",
    match: (p) => p.category === "crypto" && p.network === "solana" && p.symbol !== "SOLUSDT",
  },
  {
    id: "ethereum",
    label: "ETHEREUM",
    category: "crypto",
    match: (p) => p.category === "crypto" && p.network === "ethereum" && p.symbol !== "ETHUSDT",
  },
  {
    id: "otros",
    label: "OTROS CRIPTO",
    category: "crypto",
    match: (p) =>
      p.category === "crypto" &&
      !["bitcoin", "solana", "ethereum"].includes(p.network || "") &&
      p.symbol !== "BNBUSDT",
  },
  { id: "forex", label: "FOREX (DIVISAS)", category: "forex", match: (p) => p.category === "forex" },
  {
    id: "commodities",
    label: "COMMODITIES (METALES)",
    category: "commodities",
    match: (p) => p.category === "commodities",
  },
  { id: "indices", label: "ÍNDICES", category: "indices", match: (p) => p.category === "indices" },
];

export function isPairLive(symbol: string, prices: Map<string, LivePrice>): boolean {
  const row = prices.get(symbol);
  return Boolean(row && Number.isFinite(row.price) && row.price > 0);
}

export function pairHealth(
  target: MarketDisplayItem | string,
  prices: Map<string, LivePrice>,
  statusBySymbol: Map<string, PairMarketStatus>
): { working: boolean; reason: string } {
  const symbol = typeof target === "string" ? target : target.symbol;
  const isCrypto =
    typeof target === "string"
      ? !FOREX_MARKETS.some((f) => f.symbol === target) &&
        !COMMODITY_MARKETS.some((c) => c.symbol === target) &&
        !INDEX_MARKETS.some((i) => i.symbol === target)
      : target.category === "crypto";

  if (!isCrypto) {
    return { working: true, reason: "Operable en MT5" };
  }

  const live = isPairLive(symbol, prices);
  const status = statusBySymbol.get(symbol);
  if (status && !status.trading) {
    return { working: false, reason: status.reason || "Bloqueada en Binance" };
  }
  if (!live) {
    return { working: false, reason: "Sin señal de precio" };
  }
  return { working: true, reason: status?.reason || "Operable" };
}
