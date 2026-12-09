export interface EnginePosition {
  broker: string;
  ticket: string | number;
  symbol: string;
  side: string;
  quantity: number;
  lot?: number;
  openPrice: number;
  currentPrice: number;
  profit: number;
  sl?: number;
  tp?: number;
  openTime?: string;
  comment?: string;
  brokerAccountId?: number;
}

export interface LastOrder {
  at: string;
  broker: string;
  symbol: string;
  side: string;
  amount: string;
  ticket?: string | number;
  price?: number;
}

export function asNumber(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function normalizePosition(raw: Record<string, unknown>): EnginePosition {
  const side = String(raw.side || "").toLowerCase();
  return {
    broker: String(raw.broker || ""),
    ticket: (raw.ticket as string | number) ?? "",
    symbol: String(raw.symbol || ""),
    side: side === "sell" || side === "short" ? "sell" : "buy",
    quantity: asNumber(raw.quantity ?? raw.qty),
    lot: raw.lot != null ? asNumber(raw.lot) : undefined,
    openPrice: asNumber(raw.openPrice ?? raw.entry),
    currentPrice: asNumber(raw.currentPrice ?? raw.current),
    profit: asNumber(raw.profit ?? raw.pnl),
    sl: raw.sl != null ? asNumber(raw.sl) : undefined,
    tp: raw.tp != null ? asNumber(raw.tp) : undefined,
    openTime: typeof raw.openTime === "string" ? raw.openTime : undefined,
    comment: typeof raw.comment === "string" ? raw.comment : undefined,
    brokerAccountId: raw.brokerAccountId != null ? asNumber(raw.brokerAccountId) : undefined,
  };
}

export function money(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return "—";
  return value.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatUsd(value: number, digits = 2): string {
  if (!Number.isFinite(value) || value <= 0) return "—";
  return value.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatCompact(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "—";
  if (value >= 1e9) return `${(value / 1e9).toFixed(2)}B`;
  if (value >= 1e6) return `${(value / 1e6).toFixed(2)}M`;
  if (value >= 1e3) return `${(value / 1e3).toFixed(1)}K`;
  return value.toFixed(0);
}

export function priceDigits(price: number): number {
  if (price >= 1000) return 2;
  if (price >= 1) return 4;
  return 6;
}
