import { LUCY_FREE_DAILY_MESSAGES } from "@/lib/plans";

const STORAGE_KEY = "orion_lucy_free_quota_v1";

type QuotaState = {
  day: string; // YYYY-MM-DD
  count: number;
};

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function read(): QuotaState {
  if (typeof window === "undefined") return { day: todayKey(), count: 0 };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { day: todayKey(), count: 0 };
    const parsed = JSON.parse(raw) as QuotaState;
    if (parsed.day !== todayKey()) return { day: todayKey(), count: 0 };
    return { day: parsed.day, count: Number(parsed.count) || 0 };
  } catch {
    return { day: todayKey(), count: 0 };
  }
}

function write(state: QuotaState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* ignore */
  }
}

export function getLucyFreeQuota(): { used: number; limit: number; remaining: number } {
  const state = read();
  const used = state.count;
  const limit = LUCY_FREE_DAILY_MESSAGES;
  return { used, limit, remaining: Math.max(0, limit - used) };
}

export function consumeLucyFreeMessage(): { ok: boolean; remaining: number } {
  const state = read();
  if (state.count >= LUCY_FREE_DAILY_MESSAGES) {
    return { ok: false, remaining: 0 };
  }
  const next = { day: todayKey(), count: state.count + 1 };
  write(next);
  return { ok: true, remaining: Math.max(0, LUCY_FREE_DAILY_MESSAGES - next.count) };
}

const TRADING_RE =
  /\b(comprar|vender|compra|venta|operar|orden|órdenes|ordens|entrada|salida|stop\s*loss|take\s*profit|se[nñ]al|auto.?trad|ejecut|long|short|lotes?|apalanc)\b/i;

export function isLucyTradingRequest(text: string): boolean {
  return TRADING_RE.test(text);
}
