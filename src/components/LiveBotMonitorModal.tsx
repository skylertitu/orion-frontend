"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import FloatingModal from "@/components/FloatingModal";
import PlatformLogo from "@/components/PlatformLogo";
import { api, type StrategyLiveStatus, type StrategyRecord } from "@/lib/api";
import { formatMarketPair } from "@/lib/markets";
import { toast } from "@/lib/toast";

interface LiveBotMonitorModalProps {
  strategy: StrategyRecord | null;
  onClose: () => void;
  onToggleStrategy: (st: StrategyRecord) => Promise<void>;
}

function fmtTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleTimeString("es-EC", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
  } catch {
    return "—";
  }
}

function fmtPrice(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "—";
  if (v >= 100) return v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 5 });
}

export default function LiveBotMonitorModal({
  strategy,
  onClose,
  onToggleStrategy,
}: LiveBotMonitorModalProps) {
  const [data, setData] = useState<StrategyLiveStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [closingTicket, setClosingTicket] = useState<string | null>(null);
  const [toggling, setToggling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const strategyId = strategy?.id ?? null;

  const fetchLive = useCallback(async (silent = false) => {
    if (!strategyId) return;
    if (!silent) setLoading(true);
    try {
      const res = await api.strategies.live(strategyId);
      if (res.data) {
        setData(res.data);
      }
      setError(null);
    } catch (err: any) {
      setError(err?.message || "No se pudo consultar el estado en vivo del bot.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, [strategyId]);

  useEffect(() => {
    if (!strategyId) {
      setData(null);
      setError(null);
      return;
    }
    void fetchLive(false);
    const id = window.setInterval(() => {
      void fetchLive(true);
    }, 4000);
    return () => window.clearInterval(id);
  }, [strategyId, fetchLive]);

  async function handleClosePosition(broker: string, ticket: string) {
    setClosingTicket(ticket);
    try {
      await api.engine.closePosition(broker, ticket);
      toast.success(`Posición #${ticket} cerrada.`);
      await fetchLive(true);
    } catch (err: any) {
      toast.error(err?.message || "No se pudo cerrar la posición.");
    } finally {
      setClosingTicket(null);
    }
  }

  async function handleToggle() {
    if (!strategy) return;
    setToggling(true);
    try {
      await onToggleStrategy(strategy);
      await fetchLive(true);
    } finally {
      setToggling(false);
    }
  }

  const broker = data?.strategy.broker || String((strategy?.config as any)?.broker || "mt5").toLowerCase();
  const symbol = data?.strategy.symbol || String((strategy?.config as any)?.symbol || "XAUUSD");
  const isActive = data ? data.strategy.isActive : Boolean(strategy?.isActive);
  const acct = data?.brokerAccount;
  const risk = data?.risk;
  const telemetry = data?.telemetry;

  const riskBlockMessage =
    telemetry?.blockedByRisk ||
    risk?.lastRejectReason ||
    (risk?.wouldBlockCurrentSize && data?.strategy.estimatedNotionalUsd != null
      ? `Tamaño estimado (${data.strategy.estimatedNotionalUsd} USD) supera el tope de riesgo actual (${risk.maxOrderUsd} USD).`
      : null);

  return (
    <FloatingModal
      open={Boolean(strategy)}
      onClose={onClose}
      title={strategy ? `Monitor en vivo · ${strategy.name}` : "Monitor en vivo"}
      subtitle={`${formatMarketPair(symbol)} · ${data?.strategy.interval || String((strategy?.config as any)?.interval || "5m")} · Actualización automática cada 4s`}
      wide
    >
      <div className="space-y-4">
        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
            {error}
          </div>
        )}

        {/* FILA SUPERIOR: Estado Bot + Broker + Precio en vivo */}
        <div className="grid gap-3 sm:grid-cols-3">
          {/* Card 1: Motor 24/7 */}
          <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-500">
                Motor 24/7
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  isActive
                    ? "bg-emerald-500/15 text-emerald-400"
                    : "bg-white/[0.06] text-zinc-400"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isActive ? "bg-emerald-400 animate-pulse" : "bg-zinc-500"
                  }`}
                />
                {isActive ? "Activo" : "En pausa"}
              </span>
            </div>
            <div className="mt-2 text-sm font-semibold text-white">
              {data?.worker.running ? `Escaneando cada ${data.worker.cycleSeconds}s` : "Worker detenido"}
            </div>
            <div className="mt-1 font-mono text-[10.5px] text-zinc-400">
              Ciclo #{data?.worker.cycleCount ?? 0} · Último: {fmtTime(data?.worker.lastCycleAt)}
            </div>
          </div>

          {/* Card 2: Broker y Modo de ejecución */}
          <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-500">
                <PlatformLogo id={broker} className="h-3.5 w-3.5 text-emerald-400" />
                <span>{broker === "mt5" ? "MetaTrader 5" : broker.toUpperCase()}</span>
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[9.5px] font-bold ${
                  acct?.willExecuteOnBroker
                    ? "bg-emerald-500/15 text-emerald-300"
                    : "bg-sky-500/15 text-sky-300"
                }`}
              >
                {acct?.willExecuteOnBroker
                  ? acct.environment === "testnet"
                    ? "Directo MT5 Demo"
                    : "Directo Real"
                  : "Simulación Paper"}
              </span>
            </div>
            <div className="mt-2 truncate text-sm font-semibold text-white">
              {acct?.connected
                ? acct.balance != null
                  ? `$${acct.balance.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${acct.currency}`
                  : acct.accountName
                : "Sin cuenta conectada"}
            </div>
            <div className="mt-1 truncate font-mono text-[10.5px] text-zinc-400">
              {acct?.connected
                ? `${acct.externalRef ? `#${acct.externalRef}` : acct.accountName}${
                    broker === "mt5"
                      ? ` · Algo ${acct.tradeAllowed ? "Verde" : "Apagado"}`
                      : ""
                  }`
                : "Conecta un broker en Conexiones"}
            </div>
          </div>

          {/* Card 3: Precio en vivo */}
          <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-500">
                Precio en vivo
              </span>
              <span className="font-mono text-[10px] text-zinc-400">
                {data?.strategy.quantity ? `${data.strategy.quantity} lote` : "—"}
              </span>
            </div>
            <div className="mt-2 font-mono text-base font-bold text-white">
              {data?.livePrice != null ? `$${fmtPrice(data.livePrice)}` : loading ? "Cargando..." : "—"}
            </div>
            <div className="mt-1 font-mono text-[10.5px] text-zinc-400">
              {formatMarketPair(symbol)} · {data?.openPositions.length ?? 0} abierta(s)
            </div>
          </div>
        </div>

        {/* ALERTAS DIAGNÓSTICAS (explican al instante si algo bloquea entradas) */}
        {risk?.pausedByRisk && (
          <div className="rounded-2xl border border-red-500/35 bg-red-500/10 p-3.5 text-xs text-red-200">
            <div className="font-bold text-red-300">Motor pausado por Kill Switch / Riesgo global</div>
            <p className="mt-1 text-[11.5px] text-red-200/85">
              {risk.pauseReason || "Las entradas automáticas están detenidas temporalmente."}
            </p>
          </div>
        )}

        {!risk?.pausedByRisk && riskBlockMessage && (
          <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-amber-300">
                Señal detectada pero bloqueada por tope de riesgo
              </span>
              <span className="rounded-md bg-amber-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-200">
                Tope actual: ${risk?.maxOrderUsd ?? 50} USD
              </span>
            </div>
            <p className="mt-1 text-[11.5px] leading-relaxed text-amber-200/90">
              {riskBlockMessage}
            </p>
            <p className="mt-1.5 text-[11px] text-amber-200/75">
              Para permitir que abra esta operación en tu cuenta Demo, sube el tope máximo por orden en{" "}
              <Link href="/admin" className="font-semibold text-amber-300 underline hover:text-white">
                Control del Sistema
              </Link>{" "}
              o reduce el lotaje de la estrategia.
            </p>
          </div>
        )}

        {acct?.connected && broker === "mt5" && acct.tradeAllowed === false && (
          <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-200">
            <strong>Algo Trading apagado en MetaTrader 5:</strong> activa el botón <strong>Algo Trading</strong> en verde en tu app de MT5 para permitir abrir órdenes.
          </div>
        )}

        {/* POSICIONES ABIERTAS EN TIEMPO REAL */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-[11px] font-bold uppercase tracking-[0.14em] text-zinc-400">
              Operaciones abiertas ahora ({data?.openPositions.length ?? 0})
            </h4>
            {data?.telemetry.lastEvalAt && (
              <span className="font-mono text-[10px] text-zinc-500">
                Último análisis: {fmtTime(data.telemetry.lastEvalAt)}
              </span>
            )}
          </div>

          {!data || data.openPositions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/10 bg-white/[0.015] px-4 py-5 text-center">
              <div className="text-xs font-semibold text-zinc-300">
                Sin posiciones abiertas en {broker === "mt5" ? "MetaTrader 5" : broker.toUpperCase()}
              </div>
              <p className="mt-1 text-[11px] text-zinc-500">
                {telemetry?.lastReason || "Esperando señal válida según las reglas de tu estrategia."}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {data.openPositions.map((pos) => {
                const pnlPositive = pos.profit >= 0;
                return (
                  <div
                    key={pos.ticket}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/25 bg-[#0a0f0d] px-4 py-3"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-black uppercase ${
                            pos.side === "buy"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-red-500/20 text-red-300"
                          }`}
                        >
                          {pos.side === "buy" ? "COMPRA" : "VENTA"}
                        </span>
                        <span className="text-sm font-bold text-white">{pos.symbol}</span>
                        <span className="font-mono text-[11px] text-zinc-400">
                          {pos.volume} lote · #{pos.ticket}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-zinc-400">
                        <span>Entrada: {fmtPrice(pos.openPrice)}</span>
                        <span>Actual: {fmtPrice(pos.currentPrice)}</span>
                        {pos.sl ? <span className="text-red-300/80">SL: {fmtPrice(pos.sl)}</span> : null}
                        {pos.tp ? <span className="text-emerald-300/80">TP: {fmtPrice(pos.tp)}</span> : null}
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <div className="text-[9px] uppercase tracking-wider text-zinc-500">PnL en vivo</div>
                        <div
                          className={`font-mono text-sm font-bold ${
                            pnlPositive ? "text-emerald-400" : "text-red-400"
                          }`}
                        >
                          {pnlPositive ? "+" : ""}
                          ${pos.profit.toFixed(2)}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={closingTicket === pos.ticket}
                        onClick={() => void handleClosePosition(broker, pos.ticket)}
                        className="rounded-xl border border-red-500/35 bg-red-500/12 px-3 py-1.5 text-[11px] font-semibold text-red-200 transition hover:bg-red-500/25 disabled:opacity-40"
                      >
                        {closingTicket === pos.ticket ? "Cerrando..." : "Cerrar"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* ACTIVIDAD EN TIEMPO REAL DEL BOT */}
        <section className="space-y-2">
          <h4 className="text-[11px] font-bold uppercase tracking-[0.14em] text-zinc-400">
            Actividad en tiempo real del motor
          </h4>
          <div className="max-h-44 space-y-1.5 overflow-y-auto rounded-2xl border border-white/[0.08] bg-black/50 p-3">
            {!telemetry || telemetry.recentEvents.length === 0 ? (
              <p className="py-2 text-center text-[11px] text-zinc-500">
                Aún no hay eventos registrados en este ciclo.
              </p>
            ) : (
              telemetry.recentEvents.map((ev, idx) => {
                const badgeStyle =
                  ev.kind === "order"
                    ? "bg-emerald-500/20 text-emerald-300"
                    : ev.kind === "signal"
                      ? "bg-gold/20 text-gold"
                      : ev.kind === "risk"
                        ? "bg-amber-500/20 text-amber-300"
                        : ev.kind === "error"
                          ? "bg-red-500/20 text-red-300"
                          : "bg-white/[0.07] text-zinc-400";
                const badgeLabel =
                  ev.kind === "order"
                    ? "ORDEN"
                    : ev.kind === "signal"
                      ? "SEÑAL"
                      : ev.kind === "risk"
                        ? "RIESGO"
                        : ev.kind === "error"
                          ? "ERROR"
                          : "ESCANEO";
                return (
                  <div
                    key={`${ev.ts}-${idx}`}
                    className="flex items-start gap-2 rounded-lg px-2 py-1.5 text-[11px] hover:bg-white/[0.03]"
                  >
                    <span className="shrink-0 font-mono text-[10px] text-zinc-500">
                      {fmtTime(ev.ts)}
                    </span>
                    <span className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-bold ${badgeStyle}`}>
                      {badgeLabel}
                    </span>
                    <span className="flex-1 leading-snug text-zinc-200">{ev.message}</span>
                    {ev.price != null && (
                      <span className="shrink-0 font-mono text-[10px] text-zinc-400">
                        ${fmtPrice(ev.price)}
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* HISTORIAL RECIENTE DE ESTA ESTRATEGIA */}
        {data && data.recentTrades.length > 0 && (
          <section className="space-y-2">
            <h4 className="text-[11px] font-bold uppercase tracking-[0.14em] text-zinc-400">
              Historial reciente ({data.recentTrades.length})
            </h4>
            <div className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.015]">
              {data.recentTrades.slice(0, 5).map((tr) => (
                <div
                  key={tr.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-[11px]"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase ${
                        tr.side === "buy" ? "bg-emerald-500/15 text-emerald-300" : "bg-red-500/15 text-red-300"
                      }`}
                    >
                      {tr.side === "buy" ? "BUY" : "SELL"}
                    </span>
                    <span className="font-mono text-white">{tr.symbol}</span>
                    <span className="text-zinc-500">
                      @ {fmtPrice(tr.entryPrice)}
                      {tr.exitPrice ? ` → ${fmtPrice(tr.exitPrice)}` : ""}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 font-mono">
                    {tr.pnlPct != null && (
                      <span className={tr.pnlPct >= 0 ? "text-emerald-400" : "text-red-400"}>
                        {tr.pnlPct >= 0 ? "+" : ""}
                        {tr.pnlPct.toFixed(2)}%
                      </span>
                    )}
                    <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[9.5px] text-zinc-300">
                      {tr.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* FOOTER DE ACCIONES */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={toggling}
              onClick={() => void handleToggle()}
              className={`rounded-xl px-4 py-2 text-xs font-bold transition disabled:opacity-40 ${
                isActive
                  ? "border border-amber-500/35 bg-amber-500/12 text-amber-200 hover:bg-amber-500/20"
                  : "bg-emerald-500 text-black hover:bg-emerald-400"
              }`}
            >
              {toggling ? "Actualizando..." : isActive ? "Pausar Bot 24/7" : "Activar Bot 24/7"}
            </button>
            <button
              type="button"
              onClick={() => void fetchLive(false)}
              className="rounded-xl border border-white/12 bg-white/[0.04] px-3 py-2 text-xs font-semibold text-zinc-200 transition hover:border-white/25 hover:text-white"
            >
              Actualizar
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2 text-xs font-semibold text-zinc-300 transition hover:bg-white/[0.09] hover:text-white"
          >
            Cerrar
          </button>
        </div>
      </div>
    </FloatingModal>
  );
}
