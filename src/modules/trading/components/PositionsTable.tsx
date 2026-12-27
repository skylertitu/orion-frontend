"use client";

import { formatPair } from "@/lib/binance";
import { money, priceDigits, type EnginePosition } from "../types";

interface PositionsTableProps {
  positions: EnginePosition[];
  openPnl: number;
  closingKey: string | null;
  closingAll: boolean;
  onRefresh: () => void;
  onCloseAll: () => void;
  onCloseOne: (pos: EnginePosition) => void;
  onBreakeven: (pos: EnginePosition) => void;
}

export default function PositionsTable({
  positions,
  openPnl,
  closingKey,
  closingAll,
  onRefresh,
  onCloseAll,
  onCloseOne,
  onBreakeven,
}: PositionsTableProps) {
  return (
    <section className="rounded-2xl border border-zinc-800/80 bg-[#0c101a] p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-white">Posiciones abiertas ({positions.length})</h2>
          <p className="text-xs text-zinc-500">
            P&amp;L abierto:{" "}
            <span className={openPnl >= 0 ? "font-semibold text-emerald-400" : "font-semibold text-red-400"}>
              {openPnl >= 0 ? "+" : ""}
              {money(openPnl)}
            </span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          {positions.length > 0 && (
            <button
              type="button"
              disabled={closingAll}
              onClick={onCloseAll}
              className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-xs font-bold text-red-300 transition hover:bg-red-500/20 disabled:opacity-40"
              title="Cierre de emergencia de todas las posiciones"
            >
              {closingAll ? "Cerrando todo..." : `Cerrar todo (${positions.length})`}
            </button>
          )}
          <button
            type="button"
            onClick={onRefresh}
            className="rounded-lg border border-zinc-800 px-3 py-1.5 text-xs text-zinc-400 hover:border-zinc-700 hover:text-white"
          >
            Actualizar
          </button>
        </div>
      </div>

      {positions.length === 0 ? (
        <p className="py-6 text-center text-xs text-zinc-500">
          Sin posiciones abiertas ahora. Cuando envíes una orden aparecerá aquí.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-800 text-[10px] uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-3 py-2">Par</th>
                <th className="px-3 py-2">Lado</th>
                <th className="px-3 py-2">Cantidad</th>
                <th className="px-3 py-2">Entrada</th>
                <th className="px-3 py-2">Actual</th>
                <th className="px-3 py-2">P&amp;L</th>
                <th className="px-3 py-2">SL / TP</th>
                <th className="px-3 py-2">Broker</th>
                <th className="px-3 py-2 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60">
              {positions.map((pos, index) => {
                const digits = priceDigits(pos.currentPrice || pos.openPrice || 1);
                const key = `${pos.broker}-${pos.ticket || index}`;
                const rowClosingKey = `${pos.broker}-${pos.ticket}`;
                return (
                  <tr key={key} className="hover:bg-white/[0.02]">
                    <td className="px-3 py-3 font-semibold text-white">{formatPair(pos.symbol)}</td>
                    <td className="px-3 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          pos.side === "buy" ? "bg-emerald-500/15 text-emerald-400" : "bg-red-500/15 text-red-400"
                        }`}
                      >
                        {pos.side === "buy" ? "Compra" : "Venta"}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-zinc-300">{pos.lot || pos.quantity}</td>
                    <td className="px-3 py-3 text-zinc-400">{money(pos.openPrice, digits)}</td>
                    <td className="px-3 py-3 text-white">{money(pos.currentPrice, digits)}</td>
                    <td className="px-3 py-3">
                      <div className={`font-bold ${pos.profit >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                        {pos.profit >= 0 ? "+" : ""}
                        {money(pos.profit)}
                      </div>
                      {pos.openPrice > 0 && pos.currentPrice > 0 && (
                        <div
                          className={`text-[10px] font-medium ${
                            pos.profit >= 0 ? "text-emerald-400/70" : "text-red-400/70"
                          }`}
                        >
                          {pos.profit >= 0 ? "+" : ""}
                          {(
                            ((pos.currentPrice - pos.openPrice) / pos.openPrice) *
                            (pos.side === "buy" ? 100 : -100)
                          ).toFixed(2)}
                          %
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 text-zinc-500">
                      {pos.sl || pos.tp ? `${pos.sl ?? "—"} / ${pos.tp ?? "—"}` : "—"}
                    </td>
                    <td className="px-3 py-3 uppercase text-zinc-400">{pos.broker}</td>
                    <td className="px-3 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {pos.openPrice > 0 && (
                          <button
                            type="button"
                            onClick={() => onBreakeven(pos)}
                            className="rounded-lg border border-gold/30 bg-gold/10 px-2 py-1 text-[10px] font-bold text-gold transition hover:bg-gold/20"
                            title="Fijar Stop Loss al precio de entrada para asegurar la operación (Breakeven)"
                          >
                            BE
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={!pos.ticket || closingKey === rowClosingKey}
                          onClick={() => onCloseOne(pos)}
                          className="rounded-lg border border-zinc-700 px-2 py-1 text-[10px] font-bold uppercase text-zinc-300 hover:border-red-500/40 hover:text-red-400 disabled:opacity-40"
                        >
                          {closingKey === rowClosingKey ? "Cerrando..." : "Cerrar"}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
