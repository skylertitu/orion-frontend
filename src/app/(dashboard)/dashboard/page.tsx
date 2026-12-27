"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  api,
  type BrokerAccountPublic,
  type StrategyRecord,
  type SystemOverview,
  type TradeOrderRecord,
} from "@/lib/api";
import { displayName as userDisplayName, getUser } from "@/lib/auth";
import { formatMarketPair } from "@/lib/markets";
import { toast } from "@/lib/toast";
import { formatUsd, priceDigits } from "@/modules/trading/types";
import DashboardStatsCharts, {
  type CurvePoint,
  type DailyBarPoint,
} from "@/components/DashboardStatsCharts";

interface LivePosition {
  ticket: string;
  symbol: string;
  side: "buy" | "sell";
  openPrice: number;
  currentPrice: number;
  qty: string;
  profit: number;
  broker: string;
}

type OrderFilter = "all" | "bot" | "open" | "closed";

function greetingForHour(date = new Date()): string {
  const hour = date.getHours();
  if (hour < 12) return "Buenos días";
  if (hour < 19) return "Buenas tardes";
  return "Buenas noches";
}

function formatPct(pct: number): string {
  const sign = pct > 0 ? "+" : "";
  return `${sign}${pct.toFixed(2)}%`;
}

function formatSignedUsd(value: number): string {
  const sign = value > 0 ? "+" : value < 0 ? "-" : "";
  return `${sign}$${formatUsd(Math.abs(value), 2)}`;
}

function sourceLabel(source: TradeOrderRecord["source"]) {
  if (source === "bot") return { text: "BOT 24/7", cls: "text-gold" };
  if (source === "tradingview") return { text: "TRADINGVIEW", cls: "text-sky-400" };
  return { text: "MANUAL", cls: "text-zinc-400" };
}

function isAccountConnected(acc: BrokerAccountPublic): boolean {
  const st = String(acc.status || "").toLowerCase();
  return st === "connected" || st === "active";
}

export default function DashboardPage() {
  const user = getUser();
  const displayName = userDisplayName(user);

  const [timeStr, setTimeStr] = useState("--:--:--");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [system, setSystem] = useState<SystemOverview | null>(null);
  const [strategies, setStrategies] = useState<StrategyRecord[]>([]);
  const [trades, setTrades] = useState<TradeOrderRecord[]>([]);
  const [positions, setPositions] = useState<LivePosition[]>([]);
  const [accounts, setAccounts] = useState<BrokerAccountPublic[]>([]);
  const [orderFilter, setOrderFilter] = useState<OrderFilter>("all");
  const [togglingId, setTogglingId] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => setTimeStr(new Date().toLocaleTimeString("es", { hour12: false }));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  const loadAll = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const [sysRes, stratRes, tradesRes, posRes, accRes] = await Promise.all([
        api.system.status(),
        api.strategies.list(),
        api.engine.trades({ limit: 100 }),
        api.engine.positions(),
        api.brokerAccounts.list(),
      ]);

      if (sysRes.success && sysRes.data) setSystem(sysRes.data);
      if (stratRes.success && Array.isArray(stratRes.data)) setStrategies(stratRes.data);
      if (tradesRes.success && Array.isArray(tradesRes.data)) setTrades(tradesRes.data);
      if (accRes.success && Array.isArray(accRes.data)) setAccounts(accRes.data);

      if (posRes.success && Array.isArray(posRes.data)) {
        setPositions(
          posRes.data.map((p: any) => ({
            ticket: String(p.ticket ?? ""),
            symbol: String(p.symbol || ""),
            side: String(p.side || "buy").toLowerCase() === "sell" ? "sell" : "buy",
            openPrice: Number(p.openPrice || 0),
            currentPrice: Number(p.currentPrice || 0),
            qty: String(p.lot ?? p.quantity ?? "—"),
            profit: Number(p.profit || 0),
            broker: String(p.broker || ""),
          }))
        );
      } else {
        setPositions([]);
      }
      if (manual) toast.success("Telemetría actualizada");
    } catch {
      if (manual) toast.error("No se pudo actualizar la telemetría");
    } finally {
      setLoading(false);
      if (manual) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadAll(false);
    const id = setInterval(() => void loadAll(false), 12000);
    return () => clearInterval(id);
  }, [loadAll]);

  async function handleToggleBot(st: StrategyRecord) {
    setTogglingId(st.id);
    const res = await api.strategies.toggle(st.id);
    setTogglingId(null);
    if (res.success && res.data) {
      setStrategies((prev) => prev.map((item) => (item.id === st.id ? res.data! : item)));
      toast.success(
        res.data.isActive ? `Bot “${st.name}” activado 24/7` : `Bot “${st.name}” pausado`
      );
      void loadAll(false);
    } else {
      toast.error(res.error || "No se pudo cambiar el estado del bot");
    }
  }

  const worker = system?.worker;
  const riskPaused = Boolean(system?.risk?.pausedByRisk);
  const activeStrategies = useMemo(() => strategies.filter((s) => s.isActive), [strategies]);
  const workerRunning = Boolean(worker?.running) && !riskPaused;
  const botActivelyOperating = workerRunning && activeStrategies.length > 0;

  const autoTrades = useMemo(
    () => trades.filter((t) => t.source === "bot" || t.source === "tradingview"),
    [trades]
  );

  const perfTrades = autoTrades.length > 0 ? autoTrades : trades;

  const stats = useMemo(() => {
    const closed = perfTrades.filter((t) => t.status === "closed");
    const open = perfTrades.filter((t) => t.status === "open" || t.status === "pending");
    const failed = perfTrades.filter((t) => t.status === "failed");

    let wins = 0;
    let losses = 0;
    let totalGainPct = 0;
    let totalLossPct = 0;
    let netPct = 0;
    let bestTradePct = 0;
    let worstTradePct = 0;

    const chronological = [...closed].sort(
      (a, b) =>
        new Date(a.closedAt || a.openedAt).getTime() -
        new Date(b.closedAt || b.openedAt).getTime()
    );

    const curve: CurvePoint[] = [
      { label: "Inicio", dateLabel: "Base 0%", cumPct: 0, deltaPct: 0 },
    ];

    for (const tr of chronological) {
      const pct = tr.pnlPct != null ? tr.pnlPct * 100 : 0;
      netPct += pct;
      if (pct >= 0) {
        wins += 1;
        totalGainPct += pct;
        if (pct > bestTradePct) bestTradePct = pct;
      } else {
        losses += 1;
        totalLossPct += Math.abs(pct);
        if (pct < worstTradePct) worstTradePct = pct;
      }
      const dt = new Date(tr.closedAt || tr.openedAt);
      curve.push({
        label: formatMarketPair(tr.symbol),
        dateLabel: dt.toLocaleString("es", {
          day: "2-digit",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        }),
        cumPct: Math.round(netPct * 100) / 100,
        deltaPct: Math.round(pct * 100) / 100,
        side: tr.side,
      });
    }

    const dayNames = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
    const today = new Date();
    const dailyMap = new Map<string, DailyBarPoint>();
    const dailyOrder: string[] = [];
    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(today);
      d.setDate(today.getDate() - offset);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      dailyOrder.push(key);
      dailyMap.set(key, {
        day: dayNames[d.getDay()],
        gainPct: 0,
        lossPct: 0,
        count: 0,
      });
    }
    for (const tr of closed) {
      const d = new Date(tr.closedAt || tr.openedAt);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      const bucket = dailyMap.get(key);
      if (!bucket) continue;
      const pct = tr.pnlPct != null ? tr.pnlPct * 100 : 0;
      bucket.count += 1;
      if (pct >= 0) bucket.gainPct += pct;
      else bucket.lossPct += Math.abs(pct);
    }
    const dailyBars = dailyOrder.map((k) => dailyMap.get(k)!);

    const winRate = closed.length > 0 ? Math.round((wins / closed.length) * 100) : 0;
    const profitFactor =
      totalLossPct > 0
        ? totalGainPct / totalLossPct
        : totalGainPct > 0
          ? totalGainPct
          : null;
    const openPnlUsd = positions.reduce((sum, p) => sum + p.profit, 0);

    return {
      totalOrders: perfTrades.length,
      openCount: open.length,
      closedCount: closed.length,
      failedCount: failed.length,
      wins,
      losses,
      winRate,
      netPct: Math.round(netPct * 100) / 100,
      totalGainPct: Math.round(totalGainPct * 100) / 100,
      totalLossPct: Math.round(totalLossPct * 100) / 100,
      bestTradePct: Math.round(bestTradePct * 100) / 100,
      worstTradePct: Math.round(worstTradePct * 100) / 100,
      profitFactor,
      openPnlUsd,
      curve,
      dailyBars,
    };
  }, [perfTrades, positions]);

  const filteredTrades = useMemo(() => {
    if (orderFilter === "bot") {
      return trades.filter((t) => t.source === "bot" || t.source === "tradingview");
    }
    if (orderFilter === "open") {
      return trades.filter((t) => t.status === "open" || t.status === "pending");
    }
    if (orderFilter === "closed") {
      return trades.filter((t) => t.status === "closed" || t.status === "failed");
    }
    return trades;
  }, [trades, orderFilter]);

  const connectedAccounts = useMemo(
    () => accounts.filter(isAccountConnected),
    [accounts]
  );

  return (
    <div className="mx-auto flex w-full max-w-6xl min-w-0 flex-col gap-8 pb-16 text-white">
      {/* ENCABEZADO LIMPIO SIN CONTENEDORES */}
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                riskPaused
                  ? "bg-red-500"
                  : botActivelyOperating
                    ? "bg-emerald-400 animate-pulse"
                    : workerRunning
                      ? "bg-gold"
                      : "bg-zinc-600"
              }`}
            />
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-gold/85">
              {riskPaused
                ? "RIESGO PAUSADO"
                : botActivelyOperating
                  ? "BOT OPERANDO 24/7"
                  : workerRunning
                    ? "MOTOR EN ESPERA · 24/7"
                    : "MOTOR DETENIDO"}
            </span>
            <span className="font-mono text-[10px] text-zinc-600">· {timeStr}</span>
          </div>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            {greetingForHour()}, {displayName}
          </h1>
          <p className="mt-1 text-xs text-zinc-400">
            Control de estado del bot, rendimiento acumulado y registro de órdenes en vivo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void loadAll(true)}
            className="rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2 text-xs font-medium text-zinc-300 transition hover:border-white/20 hover:text-white disabled:opacity-40"
          >
            {refreshing ? "Actualizando…" : "Actualizar"}
          </button>
          <Link
            href="/estrategias"
            className="rounded-xl bg-gold px-4 py-2 text-xs font-bold text-black transition hover:bg-gold-light"
          >
            Configurar Bots
          </Link>
          <Link
            href="/mercado"
            className="rounded-xl border border-white/12 bg-white/[0.03] px-3.5 py-2 text-xs font-semibold text-zinc-200 transition hover:border-gold/40 hover:text-gold"
          >
            Mercado
          </Link>
        </div>
      </header>

      {/* FRANJA KPI LIMPIA SEPARADA POR LÍNEAS FINAS (0 CONTENEDORES) */}
      <section className="grid grid-cols-2 gap-6 border-y border-white/[0.08] py-6 lg:grid-cols-4">
        <Link href="/estrategias" className="group min-w-0">
          <span className="text-[11px] uppercase tracking-wider text-zinc-500">
            Estado del Bot
          </span>
          <div
            className={`mt-1.5 font-mono text-2xl font-bold tracking-tight ${
              riskPaused
                ? "text-red-400"
                : botActivelyOperating
                  ? "text-emerald-400"
                  : workerRunning
                    ? "text-gold"
                    : "text-zinc-500"
            }`}
          >
            {riskPaused
              ? "PAUSADO"
              : botActivelyOperating
                ? "ACTIVO"
                : workerRunning
                  ? "EN ESPERA"
                  : "APAGADO"}
          </div>
          <p className="mt-1 font-mono text-[11px] text-zinc-500 group-hover:text-zinc-300">
            {activeStrategies.length}/{strategies.length} bots · Ciclo #{worker?.cycleCount || 0}
          </p>
        </Link>

        <div className="min-w-0">
          <span className="text-[11px] uppercase tracking-wider text-zinc-500">
            Ganancia / Pérdida
          </span>
          <div
            className={`mt-1.5 font-mono text-2xl font-bold tracking-tight ${
              stats.netPct > 0
                ? "text-emerald-400"
                : stats.netPct < 0
                  ? "text-red-400"
                  : "text-white"
            }`}
          >
            {formatPct(stats.netPct)}
          </div>
          <p className="mt-1 font-mono text-[11px] text-zinc-500">
            <span className="text-emerald-400">+{stats.totalGainPct.toFixed(2)}%</span>
            {" · "}
            <span className="text-red-400">-{stats.totalLossPct.toFixed(2)}%</span>
            {positions.length > 0 && ` · ${formatSignedUsd(stats.openPnlUsd)}`}
          </p>
        </div>

        <div className="min-w-0">
          <span className="text-[11px] uppercase tracking-wider text-zinc-500">
            Órdenes Puestas
          </span>
          <div className="mt-1.5 font-mono text-2xl font-bold tracking-tight text-white">
            {stats.totalOrders}
          </div>
          <p className="mt-1 font-mono text-[11px] text-zinc-500">
            {stats.openCount} abiertas · {stats.closedCount} cerradas
            {stats.failedCount > 0 ? ` · ${stats.failedCount} err` : ""}
          </p>
        </div>

        <Link href="/cuentas" className="group min-w-0">
          <span className="text-[11px] uppercase tracking-wider text-zinc-500">
            Puente Brokers
          </span>
          <div className="mt-1.5 font-mono text-2xl font-bold tracking-tight text-white">
            {connectedAccounts.length}
            <span className="text-sm font-normal text-zinc-500">/{accounts.length || 3}</span>
          </div>
          <p className="mt-1 font-mono text-[11px] text-zinc-500 group-hover:text-zinc-300">
            {worker?.wsConnected ? "Feed WS activo" : "Feed en sincronización"}
          </p>
        </Link>
      </section>

      {/* GRÁFICA DE ESTADÍSTICAS + RENDIMIENTO (ABIERTA, SIN CAJAS) */}
      <DashboardStatsCharts
        curve={stats.curve}
        dailyBars={stats.dailyBars}
        wins={stats.wins}
        losses={stats.losses}
        winRate={stats.winRate}
        netPct={stats.netPct}
        totalGainPct={stats.totalGainPct}
        totalLossPct={stats.totalLossPct}
        bestTradePct={stats.bestTradePct}
        worstTradePct={stats.worstTradePct}
        profitFactor={stats.profitFactor}
        closedCount={stats.closedCount}
        cycleCount={worker?.cycleCount || 0}
        botRunning={botActivelyOperating}
      />

      {/* DOS COLUMNAS INFERIORES ABIERTAS: ÓRDENES + BOTS / CONEXIONES */}
      <section className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* IZQUIERDA: Resumen de órdenes */}
        <div className="min-w-0 lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-3">
            <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-200">
              Resumen de Órdenes
            </h2>
            <div className="flex items-center gap-4 text-[11px]">
              {(
                [
                  { id: "all", label: `Todas (${trades.length})` },
                  { id: "bot", label: `Bot (${autoTrades.length})` },
                  { id: "open", label: "Abiertas" },
                  { id: "closed", label: "Cerradas" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setOrderFilter(tab.id)}
                  className={`relative pb-1 font-semibold transition ${
                    orderFilter === tab.id ? "text-gold" : "text-zinc-500 hover:text-zinc-200"
                  }`}
                >
                  {tab.label}
                  {orderFilter === tab.id && (
                    <span className="absolute inset-x-0 bottom-[-13px] h-[2px] bg-gold" />
                  )}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <p className="py-10 text-center font-mono text-xs text-zinc-500">
              Sincronizando órdenes...
            </p>
          ) : filteredTrades.length === 0 ? (
            <div className="space-y-2 py-10 text-center">
              <p className="text-xs font-medium text-zinc-300">
                Sin órdenes registradas en este filtro
              </p>
              <p className="text-[11px] text-zinc-500">
                Activa una estrategia en{" "}
                <Link href="/estrategias" className="text-gold hover:underline">
                  Estrategias
                </Link>{" "}
                o ejecuta una orden desde{" "}
                <Link href="/mercado" className="text-gold hover:underline">
                  Mercado
                </Link>
                .
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/[0.06] font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                    <th className="py-2 pr-3 font-medium">Hora</th>
                    <th className="py-2 px-2 font-medium">Activo</th>
                    <th className="py-2 px-2 font-medium">Origen</th>
                    <th className="py-2 px-2 font-medium">Lado</th>
                    <th className="py-2 px-2 text-right font-medium">Entrada</th>
                    <th className="py-2 px-2 text-right font-medium">PnL</th>
                    <th className="py-2 pl-2 text-right font-medium">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {filteredTrades.slice(0, 14).map((tr) => {
                    const src = sourceLabel(tr.source);
                    const pnlPct = tr.pnlPct != null ? tr.pnlPct * 100 : null;
                    return (
                      <tr key={tr.id} className="transition hover:bg-white/[0.02]">
                        <td className="py-2.5 pr-3 font-mono text-[11px] text-zinc-500">
                          {new Date(tr.openedAt).toLocaleString("es", {
                            day: "2-digit",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </td>
                        <td className="py-2.5 px-2 font-mono font-bold text-white">
                          {formatMarketPair(tr.symbol)}
                        </td>
                        <td className={`py-2.5 px-2 font-mono text-[10px] font-bold ${src.cls}`}>
                          {src.text}
                        </td>
                        <td
                          className={`py-2.5 px-2 font-mono font-bold ${
                            tr.side === "buy" ? "text-emerald-400" : "text-red-400"
                          }`}
                        >
                          {tr.side === "buy" ? "BUY" : "SELL"}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono text-zinc-300">
                          {tr.entryPrice > 0
                            ? formatUsd(tr.entryPrice, priceDigits(tr.entryPrice))
                            : "—"}
                        </td>
                        <td
                          className={`py-2.5 px-2 text-right font-mono font-bold ${
                            pnlPct == null
                              ? "text-zinc-500"
                              : pnlPct >= 0
                                ? "text-emerald-400"
                                : "text-red-400"
                          }`}
                        >
                          {pnlPct != null ? formatPct(pnlPct) : "—"}
                        </td>
                        <td className="py-2.5 pl-2 text-right font-mono text-[10px] uppercase">
                          <span
                            className={
                              tr.status === "open"
                                ? "font-semibold text-emerald-400"
                                : tr.status === "pending"
                                  ? "font-semibold text-amber-400"
                                  : tr.status === "failed"
                                    ? "text-red-400"
                                    : "text-zinc-400"
                            }
                            title={tr.closeReason || tr.error || undefined}
                          >
                            {tr.status === "open"
                              ? "Abierta"
                              : tr.status === "pending"
                                ? "Pendiente"
                                : tr.status === "failed"
                                  ? "Fallida"
                                  : "Cerrada"}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* DERECHA: Bots 24/7 + Conexiones (sin cajas, líneas finas) */}
        <div className="space-y-8 border-t border-white/[0.08] pt-6 lg:col-span-5 lg:border-t-0 lg:border-l lg:border-white/[0.08] lg:pt-0 lg:pl-8">
          <div>
            <div className="mb-3 flex items-center justify-between border-b border-white/[0.08] pb-3">
              <span className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-200">
                Mis Bots ({strategies.length})
              </span>
              <Link
                href="/estrategias"
                className="font-mono text-[11px] font-semibold text-gold hover:text-gold-light"
              >
                + Nuevo bot
              </Link>
            </div>

            {strategies.length === 0 ? (
              <p className="py-4 text-xs text-zinc-500">
                Sin estrategias aún. Crea tu primer bot visual en{" "}
                <Link href="/estrategias" className="text-gold hover:underline">
                  Estrategias
                </Link>
                .
              </p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {strategies.map((st) => {
                  const cfg = (st.config || {}) as unknown as Record<string, unknown>;
                  const sym = formatMarketPair(String(cfg.symbol || "BTCUSDT"));
                  const tf = String(cfg.interval || "15m");
                  const brk = String(cfg.broker || "binance").toUpperCase();
                  return (
                    <div key={st.id} className="flex items-center justify-between gap-3 py-2.5">
                      <Link href="/estrategias" className="min-w-0 group">
                        <div className="flex items-center gap-2">
                          <span
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                              st.isActive
                                ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]"
                                : "bg-zinc-600"
                            }`}
                          />
                          <p className="truncate text-xs font-semibold text-white group-hover:text-gold">
                            {st.name}
                          </p>
                        </div>
                        <p className="mt-0.5 pl-3.5 font-mono text-[10px] text-zinc-500">
                          {sym} · {tf} · {brk}
                        </p>
                      </Link>

                      <div className="flex shrink-0 items-center gap-2.5">
                        <span
                          className={`font-mono text-[10px] font-semibold uppercase ${
                            st.isActive ? "text-emerald-400" : "text-zinc-500"
                          }`}
                        >
                          {st.isActive ? "ON" : "OFF"}
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={st.isActive}
                          disabled={togglingId === st.id}
                          onClick={() => void handleToggleBot(st)}
                          className={`relative h-4 w-7 rounded-full transition-colors disabled:opacity-40 ${
                            st.isActive ? "bg-emerald-500" : "bg-zinc-700"
                          }`}
                        >
                          <span
                            className={`block h-3 w-3 rounded-full bg-white transition-transform ${
                              st.isActive ? "translate-x-[14px]" : "translate-x-[2px]"
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="border-t border-white/[0.08] pt-6">
            <div className="mb-3 flex items-center justify-between border-b border-white/[0.08] pb-3">
              <span className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-200">
                Conexiones ({connectedAccounts.length})
              </span>
              <Link
                href="/cuentas"
                className="font-mono text-[11px] font-semibold text-gold hover:text-gold-light"
              >
                Gestionar
              </Link>
            </div>

            {accounts.length === 0 ? (
              <p className="py-4 text-xs text-zinc-500">
                Sin brokers vinculados. Conecta Binance, Bybit o MetaTrader 5 en{" "}
                <Link href="/cuentas" className="text-gold hover:underline">
                  Conexiones
                </Link>
                .
              </p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {accounts.map((acc) => {
                  const ok = isAccountConnected(acc);
                  return (
                    <div key={acc.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-zinc-100">
                          {acc.accountName}
                        </p>
                        <p className="font-mono text-[10px] uppercase text-zinc-500">
                          {acc.brokerId}
                          {acc.externalRef ? ` · #${acc.externalRef}` : ""}
                        </p>
                      </div>
                      <span
                        className={`font-mono text-[10px] font-semibold uppercase ${
                          ok ? "text-emerald-400" : "text-zinc-500"
                        }`}
                      >
                        {ok ? "ONLINE" : "OFFLINE"}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
