"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import ModuleGate from "@/components/ModuleGate";
import PlanGate from "@/components/PlanGate";
import { api, type BacktestResult, type BrokerAccountPublic, type StrategyRecord, type StrategyType } from "@/lib/api";
import { toast } from "@/lib/toast";
import { BINANCE_PAIRS } from "@/lib/binance";
import { getMarketsForBroker, defaultSymbolForBroker, formatMarketPair } from "@/lib/markets";

const inputClass =
  "mt-1 w-full appearance-none border-b border-white/15 bg-transparent py-2 pr-6 text-sm text-white outline-none focus:border-gold [color-scheme:dark]";

const INTERVALS = ["1m", "5m", "15m", "1h", "4h"];

type FormState = {
  name: string;
  description: string;
  type: StrategyType;
  broker: string;
  brokerAccountId: string;
  symbol: string;
  pairSymbol: string;
  interval: string;
  quantity: string;
  stopLoss: string;
  takeProfit: string;
  rsiPeriod: string;
  rsiOversold: string;
  rsiOverbought: string;
  zEntry: string;
  zExit: string;
  lookback: string;
};

const EMPTY: FormState = {
  name: "",
  description: "",
  type: "indicator_combination",
  broker: "binance",
  brokerAccountId: "",
  symbol: "BTCUSDT",
  pairSymbol: "ETHUSDT",
  interval: "15m",
  quantity: "0.001",
  stopLoss: "2",
  takeProfit: "4",
  rsiPeriod: "14",
  rsiOversold: "30",
  rsiOverbought: "70",
  zEntry: "2",
  zExit: "0.5",
  lookback: "100",
};

function num(value: string, fallback: number) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function buildConfig(form: FormState): Record<string, unknown> {
  const quantity = num(form.quantity, 0.001);
  const base = {
    type: form.type,
    broker: form.broker,
    symbol: form.symbol,
    interval: form.interval,
    quantity,
    stop_loss_pct: num(form.stopLoss, 2),
    take_profit_pct: num(form.takeProfit, 4),
    logic: "AND" as const,
    ...(form.brokerAccountId ? { brokerAccountId: Number(form.brokerAccountId) } : {}),
  };

  if (form.type === "spread_zscore") {
    return {
      ...base,
      pairSymbol: form.pairSymbol,
      lookback: num(form.lookback, 100),
      zscore_entry: num(form.zEntry, 2),
      zscore_exit: num(form.zExit, 0.5),
      indicators: {},
      entryConditions: [],
      exitConditions: [],
    };
  }

  const period = Math.round(num(form.rsiPeriod, 14));
  const oversold = num(form.rsiOversold, 30);
  const overbought = num(form.rsiOverbought, 70);
  return {
    ...base,
    indicators: { rsi: { period, oversold, overbought } },
    entryConditions: [{ indicator: "rsi", operator: "<", value: oversold }],
    exitConditions: [{ indicator: "rsi", operator: ">", value: overbought }],
  };
}

function typeLabel(type: string) {
  if (type === "spread_zscore") return "Spread z-score";
  if (type === "lucy") return "Lucy IA";
  return "Indicadores (RSI)";
}

export default function EstrategiasPage() {
  const [items, setItems] = useState<StrategyRecord[]>([]);
  const [accounts, setAccounts] = useState<BrokerAccountPublic[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY);
  const strategyMarkets = useMemo(() => getMarketsForBroker(form.broker), [form.broker]);
  const [backtesting, setBacktesting] = useState(false);
  const [backtest, setBacktest] = useState<BacktestResult | null>(null);

  const brokerAccounts = useMemo(
    () => accounts.filter((a) => a.brokerId === form.broker && a.status === "connected"),
    [accounts, form.broker]
  );

  async function load() {
    setLoading(true);
    const [strRes, accRes] = await Promise.all([api.strategies.list(), api.brokerAccounts.list()]);
    if (strRes.success && strRes.data) setItems(strRes.data);
    else toast.error(strRes.error || "No se pudieron cargar las estrategias");
    if (accRes.success && accRes.data) setAccounts(accRes.data);
    setLoading(false);
  }

  useEffect(() => {
    void load();
  }, []);

  function patch<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error("Pon un nombre a la estrategia.");
      return;
    }
    setSaving(true);
    const res = await api.strategies.create({
      name: form.name.trim(),
      description: form.description.trim(),
      config: buildConfig(form),
    });
    if (res.success && res.data) {
      toast.success("Estrategia creada. Actívala para que el worker la ejecute.");
      setForm(EMPTY);
      setItems((prev) => [res.data as StrategyRecord, ...prev]);
    } else {
      toast.error(res.error || "No se pudo crear");
    }
    setSaving(false);
  }

  async function onBacktest() {
    if (form.type === "spread_zscore") {
      toast.error("Backtest de spread aún no soportado.");
      return;
    }
    setBacktesting(true);
    setBacktest(null);
    const res = await api.strategies.backtest({
      broker: form.broker === "bybit" ? "bybit" : "binance",
      symbol: form.symbol,
      interval: form.interval,
      limit: 300,
      config: buildConfig(form),
    });
    if (res.success && res.data) {
      setBacktest(res.data);
      toast.success(
        `Backtest: ${res.data.trades.length} trades · PnL ${res.data.totalPnlPct}% · win ${res.data.winRate}%`
      );
    } else {
      toast.error(res.error || "No se pudo hacer backtest");
    }
    setBacktesting(false);
  }

  async function toggle(item: StrategyRecord) {
    const res = await api.strategies.toggle(item.id);
    if (res.success && res.data) {
      setItems((prev) => prev.map((s) => (s.id === item.id ? res.data as StrategyRecord : s)));
      toast.success(res.data.isActive ? "Worker la tomará en el próximo ciclo" : "Estrategia pausada");
    } else {
      toast.error(res.error || "No se pudo cambiar el estado");
    }
  }

  async function remove(item: StrategyRecord) {
    if (!window.confirm(`¿Eliminar “${item.name}”?`)) return;
    const res = await api.strategies.remove(item.id);
    if (res.success) {
      setItems((prev) => prev.filter((s) => s.id !== item.id));
      toast.success("Estrategia eliminada");
    } else {
      toast.error(res.error || "No se pudo eliminar");
    }
  }

  return (
    <ModuleGate moduleId="worker">
      <PlanGate capability="strategies_auto">
      <div className="flex w-full min-w-0 flex-col gap-10 text-white">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">Estrategias</h1>
          <p className="mt-1 max-w-xl text-sm text-white/40">
            El worker (cada 30s) opera las que estén activas. Disponible en plan Analista.
            Las estrategias tipo Lucy no se activan hasta conectar el SDK.
          </p>
        </div>

        <form onSubmit={onCreate} className="space-y-6">
          <h2 className="text-[13px] text-white/50">Nueva estrategia</h2>
          <div className="grid grid-cols-1 gap-x-6 gap-y-5 md:grid-cols-2 xl:grid-cols-4">
            <label className="text-[12px] text-white/40">
              Nombre
              <input className={inputClass} value={form.name} onChange={(e) => patch("name", e.target.value)} />
            </label>
            <label className="text-[12px] text-white/40">
              Tipo
              <select className={inputClass} value={form.type} onChange={(e) => patch("type", e.target.value as StrategyType)}>
                <option value="indicator_combination">Indicadores (RSI)</option>
                <option value="spread_zscore">Spread z-score</option>
              </select>
            </label>
            <label className="text-[12px] text-white/40">
              Broker
              <select className={inputClass} value={form.broker} onChange={(e) => patch("broker", e.target.value)}>
                <option value="binance">Binance</option>
                <option value="bybit">Bybit</option>
                <option value="mt5">MetaTrader 5</option>
              </select>
            </label>
            <label className="text-[12px] text-white/40">
              Cuenta
              <select
                className={inputClass}
                value={form.brokerAccountId}
                onChange={(e) => patch("brokerAccountId", e.target.value)}
              >
                <option value="">Primaria del broker</option>
                {brokerAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.accountName} ({a.executionMode || "demo"})
                  </option>
                ))}
              </select>
            </label>
            <label className="text-[12px] text-white/40">
              Símbolo
              <select className={inputClass} value={form.symbol} onChange={(e) => patch("symbol", e.target.value)}>
                {BINANCE_PAIRS.map((p) => (
                  <option key={p.symbol} value={p.symbol}>
                    {p.base} — {p.symbol}
                  </option>
                ))}
              </select>
            </label>
            {form.type === "spread_zscore" && (
              <label className="text-[12px] text-white/40">
                Par (spread)
                <select className={inputClass} value={form.pairSymbol} onChange={(e) => patch("pairSymbol", e.target.value)}>
                  {BINANCE_PAIRS.map((p) => (
                    <option key={p.symbol} value={p.symbol}>
                      {p.symbol}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="text-[12px] text-white/40">
              Intervalo
              <select className={inputClass} value={form.interval} onChange={(e) => patch("interval", e.target.value)}>
                {INTERVALS.map((i) => (
                  <option key={i} value={i}>{i}</option>
                ))}
              </select>
            </label>
            <label className="text-[12px] text-white/40">
              Cantidad
              <input className={inputClass} value={form.quantity} onChange={(e) => patch("quantity", e.target.value)} />
            </label>
            <label className="text-[12px] text-white/40">
              Stop loss %
              <input className={inputClass} value={form.stopLoss} onChange={(e) => patch("stopLoss", e.target.value)} />
            </label>
            <label className="text-[12px] text-white/40">
              Take profit %
              <input className={inputClass} value={form.takeProfit} onChange={(e) => patch("takeProfit", e.target.value)} />
            </label>
            {form.type === "indicator_combination" ? (
              <>
                <label className="text-[12px] text-white/40">
                  RSI periodo
                  <input className={inputClass} value={form.rsiPeriod} onChange={(e) => patch("rsiPeriod", e.target.value)} />
                </label>
                <label className="text-[12px] text-white/40">
                  RSI oversold (entrada)
                  <input className={inputClass} value={form.rsiOversold} onChange={(e) => patch("rsiOversold", e.target.value)} />
                </label>
                <label className="text-[12px] text-white/40">
                  RSI overbought (salida)
                  <input className={inputClass} value={form.rsiOverbought} onChange={(e) => patch("rsiOverbought", e.target.value)} />
                </label>
              </>
            ) : (
              <>
                <label className="text-[12px] text-white/40">
                  Z-score entrada
                  <input className={inputClass} value={form.zEntry} onChange={(e) => patch("zEntry", e.target.value)} />
                </label>
                <label className="text-[12px] text-white/40">
                  Z-score salida
                  <input className={inputClass} value={form.zExit} onChange={(e) => patch("zExit", e.target.value)} />
                </label>
                <label className="text-[12px] text-white/40">
                  Lookback
                  <input className={inputClass} value={form.lookback} onChange={(e) => patch("lookback", e.target.value)} />
                </label>
              </>
            )}
          </div>
          <label className="block text-[12px] text-white/40">
            Descripción
            <input className={inputClass} value={form.description} onChange={(e) => patch("description", e.target.value)} />
          </label>
          <div className="flex justify-end gap-6">
            <button
              type="button"
              disabled={backtesting || form.type === "spread_zscore"}
              onClick={() => void onBacktest()}
              className="text-[13px] text-white/45 hover:text-white disabled:opacity-40"
            >
              {backtesting ? "Backtest…" : "Probar (dry-run)"}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="text-[13px] text-gold hover:text-gold-light disabled:opacity-40"
            >
              {saving ? "Creando…" : "Crear estrategia"}
            </button>
          </div>
        </form>

        {backtest && (
          <section className="border-t border-white/10 pt-6">
            <h2 className="text-[13px] text-white/50">Último backtest (sin órdenes reales)</h2>
            <p className="mt-2 text-sm text-white/55">
              {backtest.symbol} · {backtest.interval} · {backtest.candles} velas · via {backtest.via}
            </p>
            <p className="mt-1 text-sm text-white/70">
              {backtest.trades.length} trades · win {backtest.winRate}% · PnL {backtest.totalPnlPct}% ·
              max DD {backtest.maxDrawdownPct}%
            </p>
          </section>
        )}

        <section className="border-t border-white/10 pt-8">
          <h2 className="mb-4 text-[13px] text-white/40">
            {loading ? "Cargando…" : `${items.length} estrategia${items.length === 1 ? "" : "s"}`}
          </h2>
          {items.length === 0 && !loading ? (
            <p className="text-sm text-white/35">Aún no hay estrategias. Crea una para que el worker pueda operar.</p>
          ) : (
            <ul className="divide-y divide-white/[0.06]">
              {items.map((item) => {
                const cfg = item.config || {};
                const lucyBlocked = cfg.type === "lucy";
                return (
                  <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="text-sm text-white">{item.name}</span>
                        <span className="text-[12px] text-white/35">
                          {item.isActive ? "Activa" : "Pausada"}
                        </span>
                      </div>
                      <p className="mt-1 text-[12px] text-white/35">
                        {typeLabel(cfg.type || "")} · {cfg.broker} · {cfg.symbol}
                        {cfg.pairSymbol ? `/${cfg.pairSymbol}` : ""} · {cfg.interval || "1m"} · qty {cfg.quantity ?? "—"}
                      </p>
                    </div>
                    <div className="flex items-center gap-4">
                      {cfg.type !== "spread_zscore" && cfg.type !== "lucy" && (
                        <button
                          type="button"
                          onClick={() => {
                            void (async () => {
                              setBacktesting(true);
                              const res = await api.strategies.backtest({
                                broker: cfg.broker === "bybit" ? "bybit" : "binance",
                                symbol: String(cfg.symbol || "BTCUSDT"),
                                interval: String(cfg.interval || "15m"),
                                limit: 300,
                                config: cfg as unknown as Record<string, unknown>,
                              });
                              if (res.success && res.data) {
                                setBacktest(res.data);
                                toast.success(`Backtest “${item.name}”: PnL ${res.data.totalPnlPct}%`);
                              } else {
                                toast.error(res.error || "Backtest falló");
                              }
                              setBacktesting(false);
                            })();
                          }}
                          disabled={backtesting}
                          className="text-[12px] text-white/35 hover:text-white disabled:opacity-40"
                        >
                          Probar
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void toggle(item)}
                        disabled={lucyBlocked && !item.isActive}
                        className="text-[12px] text-gold hover:text-gold-light disabled:opacity-40"
                      >
                        {item.isActive ? "Pausar" : lucyBlocked ? "Lucy (SDK)" : "Activar"}
                      </button>
                      <button
                        type="button"
                        onClick={() => void remove(item)}
                        className="text-[12px] text-white/35 hover:text-white"
                      >
                        Eliminar
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
      </PlanGate>
    </ModuleGate>
  );
}
