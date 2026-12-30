// ============================================================
// Orion Frontend — Multi-Market Directory & Formatter
// ============================================================

export type MarketCategory = "crypto" | "forex" | "commodities" | "indices" | "synthetics";

export interface OrionMarket {
  symbol: string;
  name: string;
  category: MarketCategory;
  base: string;
  quote: string;
  brokers: Array<"binance" | "bybit" | "mt5">;
}

export const FOREX_MARKETS: OrionMarket[] = [
  { symbol: "EURUSD", name: "Euro / Dólar USD", category: "forex", base: "EUR", quote: "USD", brokers: ["mt5"] },
  { symbol: "GBPUSD", name: "Libra / Dólar USD", category: "forex", base: "GBP", quote: "USD", brokers: ["mt5"] },
  { symbol: "USDJPY", name: "Dólar USD / Yen Japonés", category: "forex", base: "USD", quote: "JPY", brokers: ["mt5"] },
  { symbol: "AUDUSD", name: "Dólar Australiano / USD", category: "forex", base: "AUD", quote: "USD", brokers: ["mt5"] },
  { symbol: "USDCAD", name: "Dólar USD / Dólar Canadiense", category: "forex", base: "USD", quote: "CAD", brokers: ["mt5"] },
  { symbol: "USDCHF", name: "Dólar USD / Franco Suizo", category: "forex", base: "USD", quote: "CHF", brokers: ["mt5"] },
  { symbol: "NZDUSD", name: "Dólar Neozelandés / USD", category: "forex", base: "NZD", quote: "USD", brokers: ["mt5"] },
  { symbol: "EURGBP", name: "Euro / Libra", category: "forex", base: "EUR", quote: "GBP", brokers: ["mt5"] },
  { symbol: "EURJPY", name: "Euro / Yen Japonés", category: "forex", base: "EUR", quote: "JPY", brokers: ["mt5"] },
  { symbol: "GBPJPY", name: "Libra / Yen Japonés", category: "forex", base: "GBP", quote: "JPY", brokers: ["mt5"] },
];

export const COMMODITY_MARKETS: OrionMarket[] = [
  { symbol: "XAUUSD", name: "Oro / Dólar USD (Gold)", category: "commodities", base: "XAU", quote: "USD", brokers: ["mt5"] },
  { symbol: "XAGUSD", name: "Plata / Dólar USD (Silver)", category: "commodities", base: "XAG", quote: "USD", brokers: ["mt5"] },
  { symbol: "WTIUSD", name: "Petróleo WTI Crudo", category: "commodities", base: "WTI", quote: "USD", brokers: ["mt5"] },
];

export const INDEX_MARKETS: OrionMarket[] = [
  { symbol: "US30", name: "Dow Jones Industrial 30", category: "indices", base: "US30", quote: "USD", brokers: ["mt5"] },
  { symbol: "NAS100", name: "Nasdaq 100", category: "indices", base: "NAS100", quote: "USD", brokers: ["mt5"] },
  { symbol: "SPX500", name: "S&P 500", category: "indices", base: "SPX500", quote: "USD", brokers: ["mt5"] },
  { symbol: "GER40", name: "DAX 40 Alemania", category: "indices", base: "GER40", quote: "EUR", brokers: ["mt5"] },
];

export const SYNTHETIC_MARKETS: OrionMarket[] = [
  { symbol: "BOOM1000", name: "Boom 1000 Index (Deriv)", category: "synthetics", base: "BOOM1000", quote: "USD", brokers: ["mt5"] },
  { symbol: "BOOM500", name: "Boom 500 Index (Deriv)", category: "synthetics", base: "BOOM500", quote: "USD", brokers: ["mt5"] },
  { symbol: "BOOM300", name: "Boom 300 Index (Deriv)", category: "synthetics", base: "BOOM300", quote: "USD", brokers: ["mt5"] },
  { symbol: "CRASH1000", name: "Crash 1000 Index (Deriv)", category: "synthetics", base: "CRASH1000", quote: "USD", brokers: ["mt5"] },
  { symbol: "CRASH500", name: "Crash 500 Index (Deriv)", category: "synthetics", base: "CRASH500", quote: "USD", brokers: ["mt5"] },
  { symbol: "CRASH300", name: "Crash 300 Index (Deriv)", category: "synthetics", base: "CRASH300", quote: "USD", brokers: ["mt5"] },
];

export const CRYPTO_MARKETS: OrionMarket[] = [
  { symbol: "BTCUSDT", name: "Bitcoin", category: "crypto", base: "BTC", quote: "USDT", brokers: ["binance", "bybit"] },
  { symbol: "ETHUSDT", name: "Ethereum", category: "crypto", base: "ETH", quote: "USDT", brokers: ["binance", "bybit"] },
  { symbol: "SOLUSDT", name: "Solana", category: "crypto", base: "SOL", quote: "USDT", brokers: ["binance", "bybit"] },
  { symbol: "BNBUSDT", name: "BNB", category: "crypto", base: "BNB", quote: "USDT", brokers: ["binance", "bybit"] },
  { symbol: "XRPUSDT", name: "XRP", category: "crypto", base: "XRP", quote: "USDT", brokers: ["binance", "bybit"] },
  { symbol: "DOGEUSDT", name: "Dogecoin", category: "crypto", base: "DOGE", quote: "USDT", brokers: ["binance", "bybit"] },
  { symbol: "ADAUSDT", name: "Cardano", category: "crypto", base: "ADA", quote: "USDT", brokers: ["binance", "bybit"] },
  { symbol: "AVAXUSDT", name: "Avalanche", category: "crypto", base: "AVAX", quote: "USDT", brokers: ["binance", "bybit"] },
  { symbol: "LINKUSDT", name: "Chainlink", category: "crypto", base: "LINK", quote: "USDT", brokers: ["binance", "bybit"] },
  { symbol: "LTCUSDT", name: "Litecoin", category: "crypto", base: "LTC", quote: "USDT", brokers: ["binance", "bybit"] },
  { symbol: "DOTUSDT", name: "Polkadot", category: "crypto", base: "DOT", quote: "USDT", brokers: ["binance", "bybit"] },
  { symbol: "TRXUSDT", name: "TRON", category: "crypto", base: "TRX", quote: "USDT", brokers: ["binance", "bybit"] },
  { symbol: "PEPEUSDT", name: "Pepe", category: "crypto", base: "PEPE", quote: "USDT", brokers: ["binance", "bybit"] },
  { symbol: "SHIBUSDT", name: "Shiba Inu", category: "crypto", base: "SHIB", quote: "USDT", brokers: ["binance", "bybit"] },
  { symbol: "AAVEUSDT", name: "Aave", category: "crypto", base: "AAVE", quote: "USDT", brokers: ["binance", "bybit"] },
  { symbol: "ARBUSDT", name: "Arbitrum", category: "crypto", base: "ARB", quote: "USDT", brokers: ["binance", "bybit"] },
  { symbol: "OPUSDT", name: "Optimism", category: "crypto", base: "OP", quote: "USDT", brokers: ["binance", "bybit"] },
  { symbol: "SUIUSDT", name: "Sui", category: "crypto", base: "SUI", quote: "USDT", brokers: ["binance", "bybit"] },
  { symbol: "NEARUSDT", name: "NEAR Protocol", category: "crypto", base: "NEAR", quote: "USDT", brokers: ["binance", "bybit"] },
  { symbol: "APTUSDT", name: "Aptos", category: "crypto", base: "APT", quote: "USDT", brokers: ["binance", "bybit"] },
  { symbol: "INJUSDT", name: "Injective", category: "crypto", base: "INJ", quote: "USDT", brokers: ["binance", "bybit"] },
  { symbol: "ATOMUSDT", name: "Cosmos", category: "crypto", base: "ATOM", quote: "USDT", brokers: ["binance", "bybit"] },
  { symbol: "JUPUSDT", name: "Jupiter", category: "crypto", base: "JUP", quote: "USDT", brokers: ["binance", "bybit"] },
  { symbol: "RAYUSDT", name: "Raydium", category: "crypto", base: "RAY", quote: "USDT", brokers: ["binance", "bybit"] },
  { symbol: "WIFUSDT", name: "dogwifhat", category: "crypto", base: "WIF", quote: "USDT", brokers: ["binance", "bybit"] },
  { symbol: "BONKUSDT", name: "Bonk", category: "crypto", base: "BONK", quote: "USDT", brokers: ["binance", "bybit"] },
  { symbol: "RENDERUSDT", name: "Render", category: "crypto", base: "RENDER", quote: "USDT", brokers: ["binance", "bybit"] },
];

export const ALL_ORION_MARKETS: OrionMarket[] = [
  ...CRYPTO_MARKETS,
  ...FOREX_MARKETS,
  ...COMMODITY_MARKETS,
  ...INDEX_MARKETS,
  ...SYNTHETIC_MARKETS,
];

export function getMarketsForBroker(broker: string): OrionMarket[] {
  if (broker === "mt5") {
    return [...FOREX_MARKETS, ...COMMODITY_MARKETS, ...INDEX_MARKETS, ...SYNTHETIC_MARKETS];
  }
  return CRYPTO_MARKETS;
}

export function defaultSymbolForBroker(broker: string): string {
  if (broker === "mt5") return "EURUSD";
  return "BTCUSDT";
}

export function formatMarketPair(symbol: string): string {
  if (!symbol) return "";
  const s = symbol.trim().toUpperCase().replace(/\//g, "");

  const found = ALL_ORION_MARKETS.find((m) => m.symbol === s);
  if (found) {
    if (found.category === "crypto") return found.base;
    if (found.category === "indices" || found.category === "synthetics") return found.base;
    if (found.category === "commodities") {
      if (found.base === "XAU") return "Oro";
      if (found.base === "XAG") return "Plata";
      if (found.base === "WTI") return "Petróleo";
      return found.base;
    }
    return found.symbol;
  }

  for (const q of ["USDT", "USDC", "BUSD", "FDUSD"]) {
    if (s.endsWith(q) && s.length > q.length) {
      return s.slice(0, -q.length);
    }
  }

  return s;
}

