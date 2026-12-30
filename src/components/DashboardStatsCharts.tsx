"use client";

import { useMemo, useState } from "react";

export interface CurvePoint {
  label: string;
  dateLabel: string;
  cumPct: number;
  deltaPct: number;
  side?: "buy" | "sell";
}

export interface DailyBarPoint {
  day: string;
  gainPct: number;
  lossPct: number;
  count: number;
}

interface DashboardStatsChartsProps {
  curve: CurvePoint[];
  dailyBars: DailyBarPoint[];
  wins: number;
  losses: number;
  winRate: number;
  netPct: number;
  totalGainPct: number;
  totalLossPct: number;
  bestTradePct: number;
  worstTradePct: number;
  profitFactor: number | null;
  closedCount: number;
  cycleCount: number;
  botRunning: boolean;
}

function fmtPct(v: number): string {
  const sign = v > 0 ? "+" : "";
  return `${sign}${v.toFixed(2)}%`;
}

export default function DashboardStatsCharts({
  curve,
  dailyBars,
  wins,
  losses,
  winRate,
  netPct,
  totalGainPct,
  totalLossPct,
  bestTradePct,
  worstTradePct,
  profitFactor,
  closedCount,
  cycleCount,
  botRunning,
}: DashboardStatsChartsProps) {
  const [chartTab, setChartTab] = useState<"curve" | "daily">("curve");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  // Curva de rendimiento con ejes y grilla siempre visible (proporción widescreen)
  const curveGeo = useMemo(() => {
    const W = 940;
    const H = 260;
    const padL = 48;
    const padR = 22;
    const padT = 20;
    const padB = 30;
    const innerW = W - padL - padR;
    const innerH = H - padT - padB;

    const hasReal = closedCount > 0 && curve.length > 1;
    const points: CurvePoint[] = hasReal
      ? curve
      : [
          { label: "T-4", dateLabel: "Espera", cumPct: 0, deltaPct: 0 },
          { label: "T-3", dateLabel: "Espera", cumPct: 0, deltaPct: 0 },
          { label: "T-2", dateLabel: "Espera", cumPct: 0, deltaPct: 0 },
          { label: "T-1", dateLabel: "Espera", cumPct: 0, deltaPct: 0 },
          { label: "Ahora", dateLabel: "En vivo", cumPct: 0, deltaPct: 0 },
        ];

    const values = points.map((p) => p.cumPct);
    const rawMin = Math.min(0, ...values);
    const rawMax = Math.max(0, ...values);
    const padRange = Math.max(2, (rawMax - rawMin) * 0.25);
    const minVal = rawMin === 0 && rawMax === 0 ? -4 : Math.floor((rawMin - padRange) * 10) / 10;
    const maxVal = rawMin === 0 && rawMax === 0 ? 4 : Math.ceil((rawMax + padRange) * 10) / 10;
    const span = maxVal - minVal || 1;

    const toX = (i: number) =>
      points.length <= 1 ? padL + innerW : padL + (i / (points.length - 1)) * innerW;
    const toY = (v: number) => padT + ((maxVal - v) / span) * innerH;

    const coords = points.map((p, i) => ({
      ...p,
      x: toX(i),
      y: toY(p.cumPct),
    }));

    // Curva suave Bezier
    let linePath = "";
    coords.forEach((pt, i) => {
      if (i === 0) {
        linePath = `M ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
      } else {
        const prev = coords[i - 1];
        const midX = ((prev.x + pt.x) / 2).toFixed(1);
        linePath += ` C ${midX} ${prev.y.toFixed(1)}, ${midX} ${pt.y.toFixed(1)}, ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
      }
    });

    const zeroY = toY(0);
    const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${zeroY.toFixed(1)} L ${coords[0].x.toFixed(1)} ${zeroY.toFixed(1)} Z`;

    const yTicks = [maxVal, maxVal / 2, 0, minVal / 2, minVal].map((v) => ({
      val: v,
      y: toY(v),
    }));

    return { W, H, padL, padR, padT, padB, coords, linePath, areaPath, zeroY, yTicks, hasReal };
  }, [curve, closedCount]);

  // Geometría del gráfico de barras últimos 7 días (proporción widescreen)
  const barsGeo = useMemo(() => {
    const W = 940;
    const H = 260;
    const padL = 48;
    const padR = 22;
    const padT = 20;
    const padB = 30;
    const innerW = W - padL - padR;
    const innerH = H - padT - padB;
    const midY = padT + innerH / 2;

    const maxAbs = Math.max(
      2,
      ...dailyBars.map((d) => Math.max(d.gainPct, d.lossPct))
    );

    const step = innerW / Math.max(1, dailyBars.length);
    const barW = Math.min(26, Math.max(10, step * 0.28));

    const items = dailyBars.map((d, i) => {
      const cx = padL + i * step + step / 2;
      const gainH = (d.gainPct / maxAbs) * (innerH / 2 - 4);
      const lossH = (d.lossPct / maxAbs) * (innerH / 2 - 4);
      return { ...d, cx, barW, gainH, lossH };
    });

    return { W, H, padL, padR, padT, padB, midY, maxAbs, items };
  }, [dailyBars]);

  // Geometría anillo radial de Win Rate
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const winArc = closedCount > 0 ? (winRate / 100) * circumference : 0;
  const lossArc = closedCount > 0 ? ((100 - winRate) / 100) * circumference : 0;

  const accentStroke =
    !curveGeo.hasReal ? "#14b8a6" : netPct >= 0 ? "#10b981" : "#ef4444";

  const activePoint =
    hoverIdx != null && curveGeo.coords[hoverIdx]
      ? curveGeo.coords[hoverIdx]
      : curveGeo.coords[curveGeo.coords.length - 1];

  return (
    <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* GRÁFICA PRINCIPAL DE ESTADÍSTICAS (8-9 columnas widescreen) */}
      <div className="relative min-w-0 overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0a0a0a]/75 p-5 sm:p-6 backdrop-blur-2xl lg:col-span-8 xl:col-span-9">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-teal-400/50 to-transparent"
        />
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  botRunning ? "bg-emerald-400 animate-pulse" : "bg-gold"
                }`}
              />
              <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-200">
                Telemetría y Estadísticas del Bot
              </h2>
            </div>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              {curveGeo.hasReal
                ? `Curva real sobre ${closedCount} ${closedCount === 1 ? "operación cerrada" : "operaciones cerradas"}`
                : `Canal en vivo · Ciclo #${cycleCount} · Esperando primera operación cerrada`}
            </p>
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-white/[0.08] bg-black/40 p-1 text-[11px]">
            <button
              type="button"
              onClick={() => setChartTab("curve")}
              className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                chartTab === "curve"
                  ? "bg-gold/15 text-gold"
                  : "text-zinc-500 hover:text-zinc-200"
              }`}
            >
              Curva PnL %
            </button>
            <button
              type="button"
              onClick={() => setChartTab("daily")}
              className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                chartTab === "daily"
                  ? "bg-gold/15 text-gold"
                  : "text-zinc-500 hover:text-zinc-200"
              }`}
            >
              7 Días (G/P)
            </button>
          </div>
        </div>

        {/* Barra de lectura interactiva del punto seleccionado */}
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
          <div className="flex items-center gap-3">
            <span className="text-zinc-500">
              Punto: <strong className="text-zinc-200">{activePoint?.label || "Ahora"}</strong>
            </span>
            <span className="text-zinc-500">
              Acumulado:{" "}
              <strong
                className={
                  (activePoint?.cumPct || 0) > 0
                    ? "text-emerald-400"
                    : (activePoint?.cumPct || 0) < 0
                      ? "text-red-400"
                      : "text-gold"
                }
              >
                {fmtPct(activePoint?.cumPct || 0)}
              </strong>
            </span>
            {curveGeo.hasReal && activePoint && activePoint.deltaPct !== 0 && (
              <span
                className={
                  activePoint.deltaPct >= 0 ? "text-emerald-400/90" : "text-red-400/90"
                }
              >
                ({fmtPct(activePoint.deltaPct)} trade)
              </span>
            )}
          </div>
          <span className="text-[10px] uppercase tracking-wider text-zinc-500">
            {activePoint?.dateLabel || "En vivo"}
          </span>
        </div>

        {chartTab === "curve" ? (
          <div className="relative w-full">
            <svg
              viewBox={`0 0 ${curveGeo.W} ${curveGeo.H}`}
              className="h-64 w-full select-none xl:h-[290px]"
              onMouseLeave={() => setHoverIdx(null)}
            >
              <defs>
                <linearGradient id="orionAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={accentStroke} stopOpacity="0.28" />
                  <stop offset="100%" stopColor={accentStroke} stopOpacity="0.0" />
                </linearGradient>
                <filter id="orionGlow" x="-20%" y="-20%" width="140%" height="140%">
                  <feGaussianBlur stdDeviation="3" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* Grilla horizontal + etiquetas eje Y */}
              {curveGeo.yTicks.map((tick, idx) => (
                <g key={idx}>
                  <line
                    x1={curveGeo.padL}
                    y1={tick.y}
                    x2={curveGeo.W - curveGeo.padR}
                    y2={tick.y}
                    stroke={
                      tick.val === 0
                        ? "rgba(20,184,166,0.32)"
                        : "rgba(255,255,255,0.06)"
                    }
                    strokeDasharray={tick.val === 0 ? "4 4" : undefined}
                    strokeWidth="1"
                  />
                  <text
                    x={curveGeo.padL - 8}
                    y={tick.y + 3}
                    textAnchor="end"
                    fill={tick.val === 0 ? "#14b8a6" : "#52525b"}
                    fontSize="9.5"
                    fontFamily="monospace"
                  >
                    {tick.val > 0 ? `+${tick.val.toFixed(1)}%` : `${tick.val.toFixed(1)}%`}
                  </text>
                </g>
              ))}

              {/* Área degradada */}
              <path d={curveGeo.areaPath} fill="url(#orionAreaGrad)" />

              {/* Línea principal con brillo */}
              <path
                d={curveGeo.linePath}
                fill="none"
                stroke={accentStroke}
                strokeWidth="2.4"
                strokeLinecap="round"
                filter="url(#orionGlow)"
              />

              {/* Puntos interactivos y etiquetas X */}
              {curveGeo.coords.map((pt, i) => {
                const isLast = i === curveGeo.coords.length - 1;
                const isHover = hoverIdx === i;
                const showLabel =
                  curveGeo.coords.length <= 7 ||
                  i === 0 ||
                  isLast ||
                  i % Math.ceil(curveGeo.coords.length / 5) === 0;
                return (
                  <g key={`${pt.label}-${i}`}>
                    {isHover && (
                      <line
                        x1={pt.x}
                        y1={curveGeo.padT}
                        x2={pt.x}
                        y2={curveGeo.H - curveGeo.padB}
                        stroke="rgba(20,184,166,0.35)"
                        strokeDasharray="3 3"
                        strokeWidth="1"
                      />
                    )}
                    {isLast && (
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r="8"
                        fill={accentStroke}
                        opacity="0.22"
                      />
                    )}
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isHover || isLast ? 4.2 : 2.6}
                      fill={isHover ? "#ffffff" : accentStroke}
                      stroke="#080a10"
                      strokeWidth="1.5"
                    />
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r="14"
                      fill="transparent"
                      className="cursor-pointer"
                      onMouseEnter={() => setHoverIdx(i)}
                    />
                    {showLabel && (
                      <text
                        x={pt.x}
                        y={curveGeo.H - 8}
                        textAnchor="middle"
                        fill={isHover || isLast ? "#d4d4d8" : "#52525b"}
                        fontSize="9.5"
                        fontFamily="monospace"
                      >
                        {pt.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        ) : (
          /* GRÁFICO DE BARRAS GANANCIAS / PÉRDIDAS 7 DÍAS */
          <div className="relative w-full">
            <svg viewBox={`0 0 ${barsGeo.W} ${barsGeo.H}`} className="h-64 w-full select-none xl:h-[290px]">
              <line
                x1={barsGeo.padL}
                y1={barsGeo.midY}
                x2={barsGeo.W - barsGeo.padR}
                y2={barsGeo.midY}
                stroke="rgba(20,184,166,0.32)"
                strokeDasharray="4 4"
                strokeWidth="1"
              />
              <text
                x={barsGeo.padL - 8}
                y={barsGeo.padT + 6}
                textAnchor="end"
                fill="#10b981"
                fontSize="9.5"
                fontFamily="monospace"
              >
                +{barsGeo.maxAbs.toFixed(1)}%
              </text>
              <text
                x={barsGeo.padL - 8}
                y={barsGeo.midY + 3}
                textAnchor="end"
                fill="#14b8a6"
                fontSize="9.5"
                fontFamily="monospace"
              >
                0.0%
              </text>
              <text
                x={barsGeo.padL - 8}
                y={barsGeo.H - barsGeo.padB}
                textAnchor="end"
                fill="#ef4444"
                fontSize="9.5"
                fontFamily="monospace"
              >
                -{barsGeo.maxAbs.toFixed(1)}%
              </text>

              {barsGeo.items.map((item) => (
                <g key={item.day}>
                  {/* Barra ganancia (arriba) */}
                  <rect
                    x={item.cx - item.barW - 1.5}
                    y={barsGeo.midY - Math.max(2, item.gainH)}
                    width={item.barW}
                    height={Math.max(2, item.gainH)}
                    rx="3"
                    fill={item.gainPct > 0 ? "#10b981" : "rgba(255,255,255,0.06)"}
                  />
                  {/* Barra pérdida (abajo) */}
                  <rect
                    x={item.cx + 1.5}
                    y={barsGeo.midY}
                    width={item.barW}
                    height={Math.max(2, item.lossH)}
                    rx="3"
                    fill={item.lossPct > 0 ? "#ef4444" : "rgba(255,255,255,0.05)"}
                  />
                  <text
                    x={item.cx}
                    y={barsGeo.H - 8}
                    textAnchor="middle"
                    fill="#71717a"
                    fontSize="10"
                    fontFamily="monospace"
                  >
                    {item.day}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        )}
      </div>

      {/* PANEL DERECHO: ANILLO RADIAL DE EFECTIVIDAD Y MÉTRICAS DE RENDIMIENTO */}
      <div className="relative flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0a0a0a]/75 p-5 sm:p-6 backdrop-blur-2xl lg:col-span-4 xl:col-span-3">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent"
        />
        <div className="flex items-center justify-between">
          <span className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-200">
            Rendimiento
          </span>
          <span className="font-mono text-[11px] text-zinc-400">
            {wins}G · {losses}P
          </span>
        </div>

        {/* Donut / Gauge SVG ampliado */}
        <div className="my-4 flex items-center justify-center">
          <div className="relative flex h-44 w-44 items-center justify-center">
            <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
              {/* Anillo exterior decorativo tecnológico */}
              <circle
                cx="70"
                cy="70"
                r="64"
                fill="none"
                stroke="rgba(255,255,255,0.05)"
                strokeWidth="1"
                strokeDasharray="3 5"
              />
              {/* Pista base */}
              <circle
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke="rgba(255,255,255,0.07)"
                strokeWidth="9"
              />
              {/* Arco pérdidas (rojo) */}
              {lossArc > 0 && (
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke="#ef4444"
                  strokeWidth="9"
                  strokeDasharray={`${lossArc} ${circumference}`}
                  strokeDashoffset={-winArc}
                  strokeLinecap="butt"
                />
              )}
              {/* Arco ganancias (verde) */}
              {winArc > 0 && (
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke="#10b981"
                  strokeWidth="9"
                  strokeDasharray={`${winArc} ${circumference}`}
                  strokeLinecap="round"
                />
              )}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="font-mono text-2xl font-bold text-white">
                {closedCount > 0 ? `${winRate}%` : "0%"}
              </span>
              <span className="font-mono text-[9px] uppercase tracking-widest text-zinc-500">
                Win Rate
              </span>
            </div>
          </div>
        </div>

        {/* Estadísticas clave en formato HUD */}
        <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-white/[0.07] pt-3.5 font-mono text-[11px]">
          <div>
            <span className="block text-[9px] uppercase tracking-wider text-zinc-500">
              Ganancia Bruta
            </span>
            <span className="font-semibold text-emerald-400">
              +{totalGainPct.toFixed(2)}%
            </span>
          </div>
          <div>
            <span className="block text-[9px] uppercase tracking-wider text-zinc-500">
              Pérdida Bruta
            </span>
            <span className="font-semibold text-red-400">
              -{totalLossPct.toFixed(2)}%
            </span>
          </div>
          <div>
            <span className="block text-[9px] uppercase tracking-wider text-zinc-500">
              Mejor / Peor
            </span>
            <span className="text-zinc-200">
              <span className="text-emerald-400">+{bestTradePct.toFixed(1)}%</span>
              {" / "}
              <span className="text-red-400">{worstTradePct.toFixed(1)}%</span>
            </span>
          </div>
          <div>
            <span className="block text-[9px] uppercase tracking-wider text-zinc-500">
              Profit Factor
            </span>
            <span className="font-semibold text-gold">
              {profitFactor != null ? profitFactor.toFixed(2) : "—"}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
