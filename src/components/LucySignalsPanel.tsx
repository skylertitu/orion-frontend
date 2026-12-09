"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, type SignalRecord } from "@/lib/api";
import { getUser } from "@/lib/auth";
import { formatPair } from "@/lib/binance";
import { playTradeSound } from "@/lib/sound";
import { toast } from "@/lib/toast";
import { ModuleGlyph } from "@/components/ModuleGlyph";

export interface SelectedSignalData {
  symbol: string;
  action: "buy" | "sell";
  price: number;
  sl?: number;
  tp?: number;
}

interface LucySignalsPanelProps {
  onSelectSignal?: (data: SelectedSignalData) => void;
}

function priceDecimals(price: number): number {
  if (price >= 1000) return 2;
  if (price >= 1) return 4;
  return 6;
}

function fmtMoney(val: number, priceRef = val): string {
  if (!Number.isFinite(val)) return "—";
  const dec = priceDecimals(priceRef);
  return val.toLocaleString("en-US", {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  });
}

function calculateTargets(price: number, action: string) {
  const isBuy = action.toLowerCase().includes("buy") || action.toLowerCase().includes("long");
  if (isBuy) {
    const sl = parseFloat((price * 0.985).toFixed(priceDecimals(price)));
    const tp1 = parseFloat((price * 1.025).toFixed(priceDecimals(price)));
    const tp2 = parseFloat((price * 1.045).toFixed(priceDecimals(price)));
    return { isBuy: true, sl, tp1, tp2, rr: 1.67 };
  } else {
    const sl = parseFloat((price * 1.015).toFixed(priceDecimals(price)));
    const tp1 = parseFloat((price * 0.975).toFixed(priceDecimals(price)));
    const tp2 = parseFloat((price * 0.955).toFixed(priceDecimals(price)));
    return { isBuy: false, sl, tp1, tp2, rr: 1.67 };
  }
}

export default function LucySignalsPanel({ onSelectSignal }: LucySignalsPanelProps) {
  const router = useRouter();
  const [signals, setSignals] = useState<SignalRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [filterAction, setFilterAction] = useState<"all" | "buy" | "sell">("all");
  const [minConfidence, setMinConfidence] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useState<"cards" | "table">("cards");
  const lastSignalIdRef = useRef<number | null>(null);

  const load = useCallback(async (isManual = false) => {
    const userId = getUser()?.id;
    if (!userId) return;
    if (isManual) setLoading(true);

    try {
      const res = await api.signals.list(userId, { source: "lucy", limit: 30 });
      if (res.success && Array.isArray(res.data)) {
        const list = res.data as SignalRecord[];
        setSignals(list);

        // Alerta sonora si entra una señal nueva de alta convicción
        if (list.length > 0) {
          const newest = list[0];
          if (
            lastSignalIdRef.current !== null &&
            newest.id > lastSignalIdRef.current &&
            newest.confidence >= 0.75
          ) {
            const isBuy = newest.action.toLowerCase().includes("buy");
            playTradeSound(isBuy ? "buy" : "sell", true);
            toast.success(
              `Nueva señal de ${isBuy ? "COMPRA" : "VENTA"} en ${formatPair(newest.symbol)} (${(newest.confidence * 100).toFixed(0)}% convicción)`
            );
          }
          lastSignalIdRef.current = newest.id;
        }
      }
    } finally {
      if (isManual) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(false), 20000);
    return () => clearInterval(id);
  }, [load]);

  const filtered = useMemo(() => {
    return signals.filter((s) => {
      const isBuy = s.action.toLowerCase().includes("buy") || s.action.toLowerCase().includes("long");
      if (filterAction === "buy" && !isBuy) return false;
      if (filterAction === "sell" && isBuy) return false;

      const conf = s.confidence <= 1 ? s.confidence * 100 : s.confidence;
      if (minConfidence > 0 && conf < minConfidence) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const sym = s.symbol.toLowerCase();
        const rsn = (s.reason || "").toLowerCase();
        if (!sym.includes(q) && !rsn.includes(q)) return false;
      }

      return true;
    });
  }, [signals, filterAction, minConfidence, searchQuery]);

  function handleExecute(s: SignalRecord) {
    const isBuy = s.action.toLowerCase().includes("buy") || s.action.toLowerCase().includes("long");
    const targets = calculateTargets(Number(s.price), s.action);

    const payload: SelectedSignalData = {
      symbol: s.symbol,
      action: isBuy ? "buy" : "sell",
      price: Number(s.price),
      sl: targets.sl,
      tp: targets.tp1,
    };

    if (onSelectSignal) {
      onSelectSignal(payload);
    } else {
      router.push(
        `/trading?symbol=${encodeURIComponent(s.symbol)}&action=${isBuy ? "buy" : "sell"}&sl=${targets.sl}&tp=${targets.tp1}`
      );
      toast.info(`Cargando señal de ${formatPair(s.symbol)} en la terminal de trading...`);
    }
  }

  return (
    <div className="rounded-2xl border border-zinc-800/80 bg-zinc-950 p-5 shadow-xl">
      {/* Cabecera y Controles */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-bold text-white text-base">Señales Cuantitativas Lucy IA</h2>
            <span className="flex items-center gap-1.5 rounded-full border border-purple-500/30 bg-purple-500/10 px-2 py-0.5 text-[10px] font-bold text-purple-300">
              <span className="h-1.5 w-1.5 rounded-full bg-purple-400 animate-pulse" />
              Feed en Vivo
            </span>
          </div>
          <p className="mt-0.5 text-xs text-zinc-400">
            Algoritmos predictivos y análisis técnico institucional. Puedes operar cualquier señal con 1 clic.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-xl border border-white/10 bg-white/5 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode("cards")}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                viewMode === "cards" ? "bg-white/15 text-white font-bold" : "text-white/40 hover:text-white"
              }`}
            >
              Tarjetas
            </button>
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                viewMode === "table" ? "bg-white/15 text-white font-bold" : "text-white/40 hover:text-white"
              }`}
            >
              Tabla
            </button>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void load(true)}
            className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white/70 hover:bg-white/10 hover:text-white disabled:opacity-40"
          >
            <span className={loading ? "animate-spin" : ""}>↻</span>
            <span className="hidden sm:inline">Actualizar</span>
          </button>
        </div>
      </div>

      {/* Barra de Filtros */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border border-white/10 bg-white/5 p-0.5">
            <button
              type="button"
              onClick={() => setFilterAction("all")}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                filterAction === "all" ? "bg-gold text-black" : "text-white/50 hover:text-white"
              }`}
            >
              Todas ({signals.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterAction("buy")}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                filterAction === "buy" ? "bg-emerald-500 text-black font-bold" : "text-white/50 hover:text-white"
              }`}
            >
              Compras (Long)
            </button>
            <button
              type="button"
              onClick={() => setFilterAction("sell")}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                filterAction === "sell" ? "bg-red-500 text-white font-bold" : "text-white/50 hover:text-white"
              }`}
            >
              Ventas (Short)
            </button>
          </div>

          <select
            value={minConfidence}
            onChange={(e) => setMinConfidence(Number(e.target.value))}
            className="rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] text-white outline-none [color-scheme:dark]"
          >
            <option value={0}>Cualquier Convicción</option>
            <option value={60}>&gt; 60% Convicción (Moderada)</option>
            <option value={75}>&gt; 75% Convicción (Alta)</option>
            <option value={85}>&gt; 85% Convicción (Máxima)</option>
          </select>
        </div>

        <input
          type="search"
          placeholder="Filtrar por par (ej. BTC, SOL)..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="h-8 w-44 rounded-xl border border-white/10 bg-white/5 px-3 text-xs text-white placeholder-white/35 outline-none focus:border-gold/40"
        />
      </div>

      {/* Contenido principal: Tarjetas o Tabla */}
      {filtered.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 px-5 py-12 text-center">
          <p className="text-sm font-semibold text-white">No hay señales con los filtros seleccionados</p>
          <p className="mt-1 text-xs text-zinc-500">
            Ajusta los filtros o espera al siguiente escaneo automático del motor cuantitativo.
          </p>
        </div>
      ) : viewMode === "cards" ? (
        <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((s) => {
            const numPrice = Number(s.price);
            const targets = calculateTargets(numPrice, s.action);
            const confPct = Math.round(s.confidence <= 1 ? s.confidence * 100 : s.confidence);

            const isHigh = confPct >= 75;
            const isMedium = confPct >= 60 && confPct < 75;

            return (
              <div
                key={s.id}
                className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-4 transition hover:border-gold/30 hover:bg-zinc-900/70 shadow-lg"
              >
                {/* Header de la tarjeta */}
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-white text-base tracking-tight">
                          {formatPair(s.symbol)}
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                            targets.isBuy
                              ? "border border-emerald-500/40 bg-emerald-500/20 text-emerald-300"
                              : "border border-red-500/40 bg-red-500/20 text-red-300"
                          }`}
                        >
                          {targets.isBuy ? "COMPRA · LONG" : "VENTA · SHORT"}
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-xs text-zinc-300 font-semibold">
                        Entrada: <span className="text-white">${fmtMoney(numPrice)}</span>
                      </p>
                    </div>

                    <div className="text-right">
                      <span
                        className={`inline-block rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                          isHigh
                            ? "bg-purple-500/20 text-purple-300"
                            : isMedium
                              ? "bg-amber-500/20 text-amber-300"
                              : "bg-white/10 text-zinc-400"
                        }`}
                      >
                        {confPct}% Convicción
                      </span>
                    </div>
                  </div>

                  {/* Barra de progreso de Convicción */}
                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className={`h-full transition-all duration-500 ${
                        isHigh ? "bg-gradient-to-r from-purple-500 to-emerald-400" : "bg-gradient-to-r from-amber-500 to-gold"
                      }`}
                      style={{ width: `${confPct}%` }}
                    />
                  </div>

                  {/* Niveles calculados SL / TP */}
                  <div className="mt-3.5 grid grid-cols-2 gap-2 rounded-xl border border-white/5 bg-black/40 p-2.5 font-mono text-[11px]">
                    <div>
                      <span className="text-zinc-500 block text-[10px]">Stop Loss Sugerido</span>
                      <span className="font-semibold text-red-400">
                        ${fmtMoney(targets.sl, numPrice)} <span className="text-[9px]">(-1.5%)</span>
                      </span>
                    </div>
                    <div>
                      <span className="text-zinc-500 block text-[10px]">Take Profit 1</span>
                      <span className="font-semibold text-emerald-400">
                        ${fmtMoney(targets.tp1, numPrice)} <span className="text-[9px]">(+2.5%)</span>
                      </span>
                    </div>
                    <div>
                      <span className="text-zinc-500 block text-[10px]">Take Profit 2</span>
                      <span className="font-semibold text-emerald-300">
                        ${fmtMoney(targets.tp2, numPrice)} <span className="text-[9px]">(+4.5%)</span>
                      </span>
                    </div>
                    <div>
                      <span className="text-zinc-500 block text-[10px]">Ratio R:R</span>
                      <span className="font-bold text-gold">1 : {targets.rr}</span>
                    </div>
                  </div>

                  {/* Justificación de la IA */}
                  {s.reason && (
                    <div className="mt-3 text-[11px] text-zinc-400 line-clamp-2 italic">
                      &quot;{s.reason}&quot;
                    </div>
                  )}
                </div>

                {/* Footer y Botón de Ejecución */}
                <div className="mt-4 border-t border-zinc-800/80 pt-3">
                  <div className="flex items-center justify-between text-[10px] text-zinc-500 mb-2">
                    <span>{new Date(s.createdAt).toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" })}</span>
                    {s.executed ? (
                      <span className="flex items-center gap-1 text-emerald-400 font-bold">
                        <ModuleGlyph id="check" className="h-3 w-3" />
                        Ejecutada
                      </span>
                    ) : (
                      <span className="text-amber-400">Disponible</span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleExecute(s)}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-gold/40 bg-gold/10 py-2 text-xs font-bold text-gold transition hover:bg-gold hover:text-black shadow-md shadow-black/40"
                  >
                    <ModuleGlyph id="trading" className="h-3.5 w-3.5" />
                    <span>Operar en Terminal</span>
                    <span className="text-[10px] opacity-70">↵</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Vista de Tabla Compacta */
        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-left text-xs font-mono">
            <thead className="border-b border-zinc-800 text-[10px] uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-3 py-2">Par</th>
                <th className="px-3 py-2">Acción</th>
                <th className="px-3 py-2">Entrada</th>
                <th className="px-3 py-2">Convicción</th>
                <th className="px-3 py-2">Stop Loss</th>
                <th className="px-3 py-2">Take Profit</th>
                <th className="px-3 py-2">Hora</th>
                <th className="px-3 py-2 text-right">Acción</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((s) => {
                const numPrice = Number(s.price);
                const targets = calculateTargets(numPrice, s.action);
                const confPct = Math.round(s.confidence <= 1 ? s.confidence * 100 : s.confidence);

                return (
                  <tr key={s.id} className="border-b border-zinc-900 hover:bg-zinc-900/40">
                    <td className="px-3 py-3 font-bold text-white">{formatPair(s.symbol)}</td>
                    <td className="px-3 py-3">
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                          targets.isBuy
                            ? "border border-emerald-500/30 bg-emerald-500/15 text-emerald-400"
                            : "border border-red-500/30 bg-red-500/15 text-red-400"
                        }`}
                      >
                        {targets.isBuy ? "COMPRA" : "VENTA"}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-white">${fmtMoney(numPrice)}</td>
                    <td className="px-3 py-3">
                      <span
                        className={`font-bold ${
                          confPct >= 75 ? "text-purple-400" : confPct >= 60 ? "text-amber-400" : "text-zinc-400"
                        }`}
                      >
                        {confPct}%
                      </span>
                    </td>
                    <td className="px-3 py-3 text-red-400">${fmtMoney(targets.sl, numPrice)}</td>
                    <td className="px-3 py-3 text-emerald-400">${fmtMoney(targets.tp1, numPrice)}</td>
                    <td className="px-3 py-3 text-zinc-500">
                      {new Date(s.createdAt).toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" })}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleExecute(s)}
                        className="inline-flex items-center gap-1 rounded-lg border border-gold/30 bg-gold/10 px-2.5 py-1 text-[11px] font-bold text-gold hover:bg-gold hover:text-black transition"
                      >
                        <ModuleGlyph id="trading" className="h-3 w-3" />
                        <span>Operar</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
