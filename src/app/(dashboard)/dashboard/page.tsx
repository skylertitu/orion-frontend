"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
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
import {
  RevealBlock,
  SPATIAL_SPRING,
  StaggerGroup,
  StaggerItem,
} from "@/components/MotionPrimitives";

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

interface MarketPulseItem {
  symbol: string;
  pair: string;
  price: number;
  change: number;
}

type OrderFilter = "all" | "bot" | "open" | "closed";

const PULSE_SYMBOLS = ["BTC", "ETH", "SOL", "BNB", "XRP", "ADA"];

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
  if (source === "bot") return { text: "BOT 24/7", cls: "text-teal-400" };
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
  const reduced = useReducedMotion();

  const [timeStr, setTimeStr] = useState("--:--:--");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [system, setSystem] = useState<SystemOverview | null>(null);
  const [strategies, setStrategies] = useState<StrategyRecord[]>([]);
  const [trades, setTrades] = useState<TradeOrderRecord[]>([]);
  const [positions, setPositions] = useState<LivePosition[]>([]);
  const [accounts, setAccounts] = useState<BrokerAccountPublic[]>([]);
  const [marketPulse, setMarketPulse] = useState<MarketPulseItem[]>([]);
  const [orderFilter, setOrderFilter] = useState<OrderFilter>("all");
  const [togglingId, setTogglingId] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => setTimeStr(new Date().toLocaleTimeString("es", { hour12: false }));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  const loadPulse = useCallback(async () => {
    try {
      const res = await fetch("/api/market/tickers", { cache: "no-store" });
      if (!res.ok) return;
      const rows = (await res.json()) as MarketPulseItem[];
      if (!Array.isArray(rows)) return;
      const bySym = new Map(rows.map((r) => [r.symbol.toUpperCase(), r]));
      const ordered = PULSE_SYMBOLS.map((s) => bySym.get(s)).filter(Boolean) as MarketPulseItem[];
      setMarketPulse(ordered.length > 0 ? ordered : rows.slice(0, 6));
    } catch {
      /* mantener último pulso */
    }
  }, []);

  const loadAll = useCallback(
    async (manual = false) => {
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
        void loadPulse();
        if (manual) toast.success("Telemetría actualizada");
      } catch {
        if (manual) toast.error("No se pudo actualizar la telemetría");
      } finally {
        setLoading(false);
        if (manual) setRefreshing(false);
      }
    },
    [loadPulse]
  );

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
    <div className="flex w-full min-w-0 flex-col gap-6 pb-16 text-white">
      {/* ENCABEZADO WIDESCREEN SPATIAL DARK GLASS */}
      <header className="flex flex-col gap-4 border-b border-white/[0.07] pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-teal-300">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  riskPaused
                    ? "bg-red-500"
                    : botActivelyOperating
                      ? "bg-emerald-400 animate-pulse shadow-[0_0_8px_rgba(52,211,153,0.9)]"
                      : workerRunning
                        ? "bg-teal-400 animate-pulse"
                        : "bg-zinc-600"
                }`}
              />
              {riskPaused
                ? "RIESGO PAUSADO"
                : botActivelyOperating
                  ? "BOT OPERANDO 24/7"
                  : workerRunning
                    ? "MOTOR EN ESPERA · 24/7"
                    : "MOTOR DETENIDO"}
            </span>
            <span className="font-mono text-[11px] text-white/40">
              Ciclo #{worker?.cycleCount || 0} · {timeStr}
            </span>
          </div>

          <h1 className="mt-2.5 text-3xl font-light tracking-tight text-white sm:text-4xl">
            {greetingForHour()},{" "}
            <span className="bg-gradient-to-r from-white via-teal-100 to-teal-300 bg-clip-text font-normal text-transparent">
              {displayName}
            </span>
          </h1>
          <p className="mt-1 text-xs font-light text-white/45 sm:text-[13px]">
            Panel central de estado del bot, rendimiento en tiempo real, pulso del mercado y registro de órdenes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void loadAll(true)}
            className="rounded-xl border border-white/[0.1] bg-white/[0.03] px-4 py-2.5 text-xs font-medium text-white/75 backdrop-blur-xl transition hover:border-white/25 hover:bg-white/[0.06] hover:text-white disabled:opacity-40"
          >
            {refreshing ? "Actualizando…" : "Actualizar"}
          </button>
          <Link
            href="/cuentas"
            className="rounded-xl border border-white/[0.1] bg-white/[0.03] px-4 py-2.5 text-xs font-medium text-white/75 backdrop-blur-xl transition hover:border-white/25 hover:bg-white/[0.06] hover:text-white"
          >
            Conexiones
          </Link>
          <Link
            href="/mercado"
            className="rounded-xl border border-teal-400/25 bg-teal-400/[0.07] px-4 py-2.5 text-xs font-medium text-teal-300 backdrop-blur-xl transition hover:border-teal-400/50 hover:bg-teal-400/[0.14]"
          >
            Abrir Mercado
          </Link>
          <motion.div
            whileHover={reduced ? undefined : { scale: 1.02 }}
            whileTap={reduced ? undefined : { scale: 0.98 }}
            transition={SPATIAL_SPRING}
          >
            <Link
              href="/estrategias"
              className="inline-flex rounded-xl bg-gradient-to-r from-teal-300 via-teal-400 to-emerald-400 px-5 py-2.5 text-xs font-semibold text-black shadow-[0_8px_24px_rgba(20,184,166,0.28)] transition hover:shadow-[0_12px_32px_rgba(20,184,166,0.42)]"
            >
              Configurar Bots
            </Link>
          </motion.div>
        </div>
      </header>

      {/* PULSO DEL MERCADO EN VIVO (APROVECHA TODO EL ANCHO DE PANTALLA) */}
      {marketPulse.length > 0 && (
        <RevealBlock delay={0.02}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {marketPulse.map((item) => {
              const up = item.change >= 0;
              return (
                <Link
                  key={item.pair}
                  href="/mercado"
                  className="group flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-2.5 transition hover:border-teal-400/30 hover:bg-white/[0.04]"
                >
                  <div className="min-w-0">
                    <span className="block font-mono text-[11px] font-semibold text-white group-hover:text-teal-300">
                      {item.symbol}
                    </span>
                    <span className="font-mono text-xs text-white/75">
                      ${formatUsd(item.price, priceDigits(item.price))}
                    </span>
                  </div>
                  <span
                    className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                      up
                        ? "bg-emerald-500/10 text-emerald-400"
                        : "bg-rose-500/10 text-rose-400"
                    }`}
                  >
                    {up ? "+" : ""}
                    {item.change.toFixed(2)}%
                  </span>
                </Link>
              );
            })}
          </div>
        </RevealBlock>
      )}

      {/* FRANJA KPI WIDESCREEN CON TARJETAS OLED LIGERAS */}
      <StaggerGroup className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StaggerItem className="min-w-0">
          <Link
            href="/estrategias"
            className="group relative block h-full overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0a0a0a]/75 p-5 backdrop-blur-2xl transition hover:-translate-y-0.5 hover:border-teal-400/35"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-teal-400/50 to-transparent opacity-60 transition group-hover:opacity-100"
            />
            <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/45">
              Estado del Bot
            </span>
            <div
              className={`mt-2 font-mono text-3xl font-semibold tracking-tight xl:text-[34px] ${
                riskPaused
                  ? "text-red-400"
                  : botActivelyOperating
                    ? "text-emerald-400"
                    : workerRunning
                      ? "text-teal-400"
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
            <p className="mt-2 font-mono text-xs text-white/45 group-hover:text-white/70">
              {activeStrategies.length}/{strategies.length} bots activos · Ciclo #{worker?.cycleCount || 0}
            </p>
          </Link>
        </StaggerItem>

        <StaggerItem className="min-w-0">
          <div className="relative h-full overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0a0a0a]/75 p-5 backdrop-blur-2xl">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent"
            />
            <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/45">
              Ganancia / Pérdida
            </span>
            <div
              className={`mt-2 font-mono text-3xl font-semibold tracking-tight xl:text-[34px] ${
                stats.netPct > 0
                  ? "text-emerald-400"
                  : stats.netPct < 0
                    ? "text-rose-400"
                    : "text-white"
              }`}
            >
              {formatPct(stats.netPct)}
            </div>
            <p className="mt-2 font-mono text-xs text-white/45">
              <span className="text-emerald-400">+{stats.totalGainPct.toFixed(2)}%</span>
              {" · "}
              <span className="text-rose-400">-{stats.totalLossPct.toFixed(2)}%</span>
              {positions.length > 0 && ` · ${formatSignedUsd(stats.openPnlUsd)}`}
            </p>
          </div>
        </StaggerItem>

        <StaggerItem className="min-w-0">
          <div className="relative h-full overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0a0a0a]/75 p-5 backdrop-blur-2xl">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent"
            />
            <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/45">
              Órdenes Puestas
            </span>
            <div className="mt-2 font-mono text-3xl font-semibold tracking-tight text-white xl:text-[34px]">
              {stats.totalOrders}
            </div>
            <p className="mt-2 font-mono text-xs text-white/45">
              {stats.openCount} abiertas · {stats.closedCount} cerradas
              {stats.failedCount > 0 ? ` · ${stats.failedCount} err` : ""}
            </p>
          </div>
        </StaggerItem>

        <StaggerItem className="min-w-0">
          <Link
            href="/cuentas"
            className="group relative block h-full overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0a0a0a]/75 p-5 backdrop-blur-2xl transition hover:-translate-y-0.5 hover:border-teal-400/35"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent"
            />
            <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/45">
              Puente Brokers
            </span>
            <div className="mt-2 font-mono text-3xl font-semibold tracking-tight text-white xl:text-[34px]">
              {connectedAccounts.length}
              <span className="text-lg font-normal text-white/35">/{accounts.length || 3}</span>
            </div>
            <p className="mt-2 font-mono text-xs text-white/45 group-hover:text-white/70">
              {worker?.wsConnected ? "Feed WebSocket activo" : "Feed en sincronización"}
            </p>
          </Link>
        </StaggerItem>
      </StaggerGroup>

      {/* GRÁFICA AMPLIADA DE ESTADÍSTICAS + RENDIMIENTO */}
      <RevealBlock delay={0.06}>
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
      </RevealBlock>

      {/* POSICIONES ABIERTAS EN VIVO (CUANDO EXISTEN) */}
      {positions.length > 0 && (
        <RevealBlock delay={0.08}>
          <div className="rounded-2xl border border-emerald-400/20 bg-emerald-500/[0.04] p-5 backdrop-blur-xl">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-emerald-300">
                Posiciones Abiertas en Vivo ({positions.length})
              </span>
              <span
                className={`font-mono text-xs font-semibold ${
                  stats.openPnlUsd >= 0 ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                PnL flotante: {formatSignedUsd(stats.openPnlUsd)}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
              {positions.map((pos) => (
                <div
                  key={`${pos.broker}-${pos.ticket}`}
                  className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-black/50 px-3.5 py-2.5"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-white">
                        {formatMarketPair(pos.symbol)}
                      </span>
                      <span
                        className={`font-mono text-[10px] font-bold uppercase ${
                          pos.side === "buy" ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {pos.side}
                      </span>
                    </div>
                    <p className="font-mono text-[10px] text-white/45">
                      {pos.broker.toUpperCase()} · Cant: {pos.qty} · Ent: $
                      {formatUsd(pos.openPrice, priceDigits(pos.openPrice))}
                    </p>
                  </div>
                  <span
                    className={`font-mono text-xs font-bold ${
                      pos.profit >= 0 ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    {formatSignedUsd(pos.profit)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </RevealBlock>
      )}

      {/* WORKSPACE INFERIOR WIDESCREEN: 8 COLS ÓRDENES + 4 COLS BOTS & CONEXIONES */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* IZQUIERDA: Resumen de órdenes */}
        <div className="min-w-0 rounded-2xl border border-white/[0.08] bg-[#0a0a0a]/75 p-5 sm:p-6 backdrop-blur-2xl lg:col-span-8 xl:col-span-9">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-3.5">
            <div>
              <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-200">
                Resumen de Órdenes
              </h2>
              <p className="mt-0.5 text-[11px] text-white/40">
                Historial reciente de ejecuciones manuales y automáticas del motor 24/7.
              </p>
            </div>
            <div className="flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-black/50 p-1 text-[11px]">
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
                  className={`rounded-lg px-3 py-1.5 font-medium transition ${
                    orderFilter === tab.id
                      ? "bg-white text-black font-semibold"
                      : "text-white/50 hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <p className="py-14 text-center font-mono text-xs text-white/45">
              Sincronizando órdenes...
            </p>
          ) : filteredTrades.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-14 text-center">
              <p className="text-sm font-light text-white/75">
                Sin órdenes registradas en este filtro
              </p>
              <p className="text-xs font-light text-white/40">
                Activa una estrategia en{" "}
                <Link href="/estrategias" className="text-teal-400 hover:underline">
                  Estrategias
                </Link>{" "}
                o ejecuta una orden desde{" "}
                <Link href="/mercado" className="text-teal-400 hover:underline">
                  Mercado
                </Link>
                .
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/[0.06] font-mono text-[10px] uppercase tracking-wider text-white/40">
                    <th className="py-2.5 pr-3 font-medium">Hora</th>
                    <th className="py-2.5 px-2.5 font-medium">Activo</th>
                    <th className="py-2.5 px-2.5 font-medium">Broker</th>
                    <th className="py-2.5 px-2.5 font-medium">Origen</th>
                    <th className="py-2.5 px-2.5 font-medium">Lado</th>
                    <th className="py-2.5 px-2.5 text-right font-medium">Entrada</th>
                    <th className="py-2.5 px-2.5 text-right font-medium">PnL</th>
                    <th className="py-2.5 pl-2.5 text-right font-medium">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {filteredTrades.slice(0, 16).map((tr) => {
                    const src = sourceLabel(tr.source);
                    const pnlPct = tr.pnlPct != null ? tr.pnlPct * 100 : null;
                    return (
                      <tr key={tr.id} className="transition hover:bg-white/[0.025]">
                        <td className="py-3 pr-3 font-mono text-[11px] text-white/45">
                          {new Date(tr.openedAt).toLocaleString("es", {
                            day: "2-digit",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </td>
                        <td className="py-3 px-2.5 font-mono font-semibold text-white">
                          {formatMarketPair(tr.symbol)}
                        </td>
                        <td className="py-3 px-2.5 font-mono text-[11px] uppercase text-white/55">
                          {tr.broker || "—"}
                        </td>
                        <td className={`py-3 px-2.5 font-mono text-[10px] font-semibold ${src.cls}`}>
                          {src.text}
                        </td>
                        <td
                          className={`py-3 px-2.5 font-mono font-semibold ${
                            tr.side === "buy" ? "text-emerald-400" : "text-rose-400"
                          }`}
                        >
                          {tr.side === "buy" ? "BUY" : "SELL"}
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono text-white/80">
                          {tr.entryPrice > 0
                            ? `$${formatUsd(tr.entryPrice, priceDigits(tr.entryPrice))}`
                            : "—"}
                        </td>
                        <td
                          className={`py-3 px-2.5 text-right font-mono font-semibold ${
                            pnlPct == null
                              ? "text-white/35"
                              : pnlPct >= 0
                                ? "text-emerald-400"
                                : "text-rose-400"
                          }`}
                        >
                          {pnlPct != null ? formatPct(pnlPct) : "—"}
                        </td>
                        <td className="py-3 pl-2.5 text-right font-mono text-[10px] uppercase">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 font-semibold ${
                              tr.status === "open"
                                ? "bg-emerald-500/10 text-emerald-400"
                                : tr.status === "pending"
                                  ? "bg-amber-500/10 text-amber-300"
                                  : tr.status === "failed"
                                    ? "bg-rose-500/10 text-rose-400"
                                    : "bg-white/[0.05] text-white/55"
                            }`}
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

        {/* DERECHA: Bots 24/7 + Conexiones */}
        <div className="flex flex-col gap-6 lg:col-span-4 xl:col-span-3">
          <div className="rounded-2xl border border-white/[0.08] bg-[#0a0a0a]/75 p-5 backdrop-blur-2xl">
            <div className="mb-3 flex items-center justify-between border-b border-white/[0.08] pb-3">
              <span className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-200">
                Mis Bots ({strategies.length})
              </span>
              <Link
                href="/estrategias"
                className="font-mono text-[11px] font-semibold text-teal-400 hover:text-teal-300"
              >
                + Nuevo bot
              </Link>
            </div>

            {strategies.length === 0 ? (
              <p className="py-5 text-xs font-light leading-relaxed text-white/45">
                Sin estrategias aún. Crea tu primer bot visual en{" "}
                <Link href="/estrategias" className="text-teal-400 hover:underline">
                  Estrategias
                </Link>{" "}
                para operar automáticamente 24/7.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {strategies.map((st) => {
                  const cfg = (st.config || {}) as unknown as Record<string, unknown>;
                  const sym = formatMarketPair(String(cfg.symbol || "BTCUSDT"));
                  const tf = String(cfg.interval || "15m");
                  const brk = String(cfg.broker || "binance").toUpperCase();
                  return (
                    <div key={st.id} className="flex items-center justify-between gap-3 py-3">
                      <Link href="/estrategias" className="group min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                              st.isActive
                                ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]"
                                : "bg-zinc-600"
                            }`}
                          />
                          <p className="truncate text-xs font-medium text-white group-hover:text-teal-300">
                            {st.name}
                          </p>
                        </div>
                        <p className="mt-0.5 pl-3.5 font-mono text-[10px] text-white/40">
                          {sym} · {tf} · {brk}
                        </p>
                      </Link>

                      <div className="flex shrink-0 items-center gap-2.5">
                        <span
                          className={`font-mono text-[10px] font-semibold uppercase ${
                            st.isActive ? "text-emerald-400" : "text-white/35"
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

          <div className="rounded-2xl border border-white/[0.08] bg-[#0a0a0a]/75 p-5 backdrop-blur-2xl">
            <div className="mb-3 flex items-center justify-between border-b border-white/[0.08] pb-3">
              <span className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-200">
                Conexiones ({connectedAccounts.length})
              </span>
              <Link
                href="/cuentas"
                className="font-mono text-[11px] font-semibold text-teal-400 hover:text-teal-300"
              >
                Gestionar
              </Link>
            </div>

            {accounts.length === 0 ? (
              <p className="py-5 text-xs font-light leading-relaxed text-white/45">
                Sin brokers vinculados. Conecta Binance, Bybit o MetaTrader 5 en{" "}
                <Link href="/cuentas" className="text-teal-400 hover:underline">
                  Conexiones
                </Link>
                .
              </p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {accounts.map((acc) => {
                  const ok = isAccountConnected(acc);
                  return (
                    <div key={acc.id} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-white">
                          {acc.accountName}
                        </p>
                        <p className="font-mono text-[10px] uppercase text-white/40">
                          {acc.brokerId}
                          {acc.externalRef ? ` · #${acc.externalRef}` : ""}
                        </p>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase ${
                          ok ? "text-emerald-400" : "text-white/35"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            ok ? "bg-emerald-400" : "bg-white/25"
                          }`}
                        />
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
