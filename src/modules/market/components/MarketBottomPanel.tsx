"use client";

import type { TradeOrderRecord } from "@/lib/api";
import { formatMarketPair } from "@/lib/markets";
import { formatUsd, priceDigits, type EnginePosition } from "@/modules/trading/types";

interface MarketBottomPanelProps {
  bottomTab: "positions" | "orders" | "history";
  onTabChange: (tab: "positions" | "orders" | "history") => void;
  positions: EnginePosition[];
  trades: TradeOrderRecord[];
  openPnl: number;
  closingTicket: string | number | null;
  onClosePosition: (broker: string, ticket: string | number) => void;
}

function sourceBadge(source: TradeOrderRecord["source"]) {
  if (source === "bot") return { label: "BOT 24/7", cls: "bg-gold/15 text-gold" };
  if (source === "tradingview") return { label: "TRADINGVIEW", cls: "bg-sky-500/15 text-sky-400" };
  return { label: "MANUAL", cls: "bg-white/[0.06] text-zinc-400" };
}

export default function MarketBottomPanel({
  bottomTab,
  onTabChange,
  positions,
  trades,
  openPnl,
  closingTicket,
  onClosePosition,
}: MarketBottomPanelProps) {
  const closedTrades = trades.filter((t) => t.status === "closed" || t.status === "failed");

  return (
    <div
      className="shrink-0 border-t border-white/10 bg-[#0a0a0a]"
      style={{ maxHeight: "220px", display: "flex", flexDirection: "column" }}
    >
      <div className="flex gap-4 border-b border-white/10 px-4 text-[11px] font-bold uppercase tracking-wider shrink-0">
        {(["positions", "orders", "history"] as const).map((tab) => {
          const count =
            tab === "positions"
              ? positions.length
              : tab === "orders"
                ? trades.length
                : closedTrades.length;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => onTabChange(tab)}
              className={`py-2 flex items-center gap-1.5 ${
                bottomTab === tab ? "border-b-2 border-gold text-gold" : "text-zinc-600 hover:text-zinc-400"
              }`}
            >
              <span>{tab === "positions" ? "Posiciones" : tab === "orders" ? "Órdenes" : "Historial"}</span>
              {count > 0 && <span className="text-[10px] font-mono opacity-75">({count})</span>}
            </button>
          );
        })}
        {positions.length > 0 && (
          <span className="ml-auto py-2 text-white/30 font-mono text-[10px]">
            PnL:{" "}
            <span className={openPnl >= 0 ? "text-emerald-400" : "text-red-400"}>
              {openPnl >= 0 ? "+" : ""}
              {formatUsd(openPnl, 2)}
            </span>
          </span>
        )}
      </div>

      <div className="overflow-y-auto scrollbar-none flex-1">
        {bottomTab === "positions" &&
          (positions.length === 0 ? (
            <div className="px-4 py-4 text-center text-xs text-zinc-500">Sin posiciones abiertas.</div>
          ) : (
            <table className="w-full text-[11px]">
              <thead className="sticky top-0 bg-[#0a0a0a]">
                <tr className="text-white/30 border-b border-white/5">
                  <th className="text-left px-3 py-1.5 font-normal">Símbolo</th>
                  <th className="text-left px-2 py-1.5 font-normal">Lado</th>
                  <th className="text-right px-2 py-1.5 font-normal">Entrada</th>
                  <th className="text-right px-2 py-1.5 font-normal">Actual</th>
                  <th className="text-right px-2 py-1.5 font-normal">PnL</th>
                  <th className="text-right px-2 py-1.5 font-normal">Cant.</th>
                  <th className="px-2 py-1.5" />
                </tr>
              </thead>
              <tbody>
                {positions.map((pos) => (
                  <tr
                    key={`${pos.broker}-${pos.ticket}`}
                    className="border-b border-white/5 hover:bg-white/[0.02]"
                  >
                    <td className="px-3 py-2 font-medium text-white">{formatMarketPair(pos.symbol)}</td>
                    <td
                      className={`px-2 py-2 font-bold ${
                        pos.side === "buy" ? "text-emerald-400" : "text-red-400"
                      }`}
                    >
                      {pos.side === "buy" ? "BUY" : "SELL"}
                    </td>
                    <td className="px-2 py-2 text-right font-mono text-zinc-300">
                      {formatUsd(pos.openPrice, priceDigits(pos.openPrice))}
                    </td>
                    <td className="px-2 py-2 text-right font-mono text-zinc-300">
                      {formatUsd(pos.currentPrice, priceDigits(pos.currentPrice))}
                    </td>
                    <td
                      className={`px-2 py-2 text-right font-mono font-bold ${
                        pos.profit >= 0 ? "text-emerald-400" : "text-red-400"
                      }`}
                    >
                      {pos.profit >= 0 ? "+" : ""}
                      {formatUsd(pos.profit)}
                    </td>
                    <td className="px-2 py-2 text-right font-mono text-zinc-400">
                      {pos.lot ?? pos.quantity}
                    </td>
                    <td className="px-2 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => onClosePosition(pos.broker, pos.ticket)}
                        disabled={closingTicket === pos.ticket}
                        className="rounded px-2 py-0.5 text-[10px] font-bold text-red-400 border border-red-400/30 hover:bg-red-400/10 disabled:opacity-40"
                      >
                        {closingTicket === pos.ticket ? "…" : "Cerrar"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ))}

        {bottomTab === "orders" &&
          (trades.length === 0 ? (
            <div className="px-4 py-4 text-center text-xs text-zinc-500">
              Aún no se han ejecutado órdenes automáticas ni manuales.
            </div>
          ) : (
            <table className="w-full text-[11px]">
              <thead className="sticky top-0 bg-[#0a0a0a]">
                <tr className="text-white/30 border-b border-white/5">
                  <th className="text-left px-3 py-1.5 font-normal">Hora</th>
                  <th className="text-left px-2 py-1.5 font-normal">Par</th>
                  <th className="text-left px-2 py-1.5 font-normal">Origen</th>
                  <th className="text-left px-2 py-1.5 font-normal">Lado</th>
                  <th className="text-right px-2 py-1.5 font-normal">Cant.</th>
                  <th className="text-right px-2 py-1.5 font-normal">Entrada</th>
                  <th className="text-left px-2 py-1.5 font-normal">Broker</th>
                  <th className="text-right px-3 py-1.5 font-normal">Estado</th>
                </tr>
              </thead>
              <tbody>
                {trades.map((tr) => {
                  const src = sourceBadge(tr.source);
                  return (
                    <tr key={tr.id} className="border-b border-white/5 hover:bg-white/[0.02]">
                      <td className="px-3 py-1.5 font-mono text-zinc-500">
                        {new Date(tr.openedAt).toLocaleTimeString("es", {
                          hour: "2-digit",
                          minute: "2-digit",
                          second: "2-digit",
                        })}
                      </td>
                      <td className="px-2 py-1.5 font-semibold text-white">{formatMarketPair(tr.symbol)}</td>
                      <td className="px-2 py-1.5">
                        <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${src.cls}`}>
                          {src.label}
                        </span>
                      </td>
                      <td className={`px-2 py-1.5 font-bold ${tr.side === "buy" ? "text-emerald-400" : "text-red-400"}`}>
                        {tr.side === "buy" ? "COMPRA" : "VENTA"}
                      </td>
                      <td className="px-2 py-1.5 text-right font-mono text-zinc-300">
                        {tr.lot != null ? `${tr.lot} lot` : tr.quantity ?? "—"}
                      </td>
                      <td className="px-2 py-1.5 text-right font-mono text-zinc-300">
                        {tr.entryPrice > 0 ? formatUsd(tr.entryPrice, priceDigits(tr.entryPrice)) : "—"}
                      </td>
                      <td className="px-2 py-1.5 uppercase text-zinc-400">{tr.broker}</td>
                      <td className="px-3 py-1.5 text-right font-semibold">
                        <span
                          className={
                            tr.status === "open"
                              ? "text-emerald-400"
                              : tr.status === "failed"
                                ? "text-red-400"
                                : "text-zinc-400"
                          }
                        >
                          {tr.status === "open" ? "Abierta" : tr.status === "failed" ? "Fallida" : "Cerrada"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ))}

        {bottomTab === "history" &&
          (closedTrades.length === 0 ? (
            <div className="px-4 py-4 text-center text-xs text-zinc-500">Sin historial cerrado aún.</div>
          ) : (
            <table className="w-full text-[11px]">
              <thead className="sticky top-0 bg-[#0a0a0a]">
                <tr className="text-white/30 border-b border-white/5">
                  <th className="text-left px-3 py-1.5 font-normal">Fecha</th>
                  <th className="text-left px-2 py-1.5 font-normal">Par</th>
                  <th className="text-left px-2 py-1.5 font-normal">Origen</th>
                  <th className="text-left px-2 py-1.5 font-normal">Lado</th>
                  <th className="text-right px-2 py-1.5 font-normal">Entrada</th>
                  <th className="text-right px-2 py-1.5 font-normal">Salida</th>
                  <th className="text-right px-2 py-1.5 font-normal">PnL %</th>
                  <th className="text-right px-3 py-1.5 font-normal">Motivo</th>
                </tr>
              </thead>
              <tbody>
                {closedTrades.map((tr) => {
                  const src = sourceBadge(tr.source);
                  const pnl = tr.pnlPct != null ? tr.pnlPct * 100 : null;
                  return (
                    <tr key={tr.id} className="border-b border-white/5 hover:bg-white/[0.02]">
                      <td className="px-3 py-1.5 font-mono text-zinc-500">
                        {new Date(tr.closedAt || tr.openedAt).toLocaleString("es", {
                          month: "short",
                          day: "2-digit",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                      <td className="px-2 py-1.5 font-semibold text-white">{formatMarketPair(tr.symbol)}</td>
                      <td className="px-2 py-1.5">
                        <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${src.cls}`}>
                          {src.label}
                        </span>
                      </td>
                      <td className={`px-2 py-1.5 font-bold ${tr.side === "buy" ? "text-emerald-400" : "text-red-400"}`}>
                        {tr.side === "buy" ? "COMPRA" : "VENTA"}
                      </td>
                      <td className="px-2 py-1.5 text-right font-mono text-zinc-300">
                        {tr.entryPrice > 0 ? formatUsd(tr.entryPrice, priceDigits(tr.entryPrice)) : "—"}
                      </td>
                      <td className="px-2 py-1.5 text-right font-mono text-zinc-300">
                        {tr.exitPrice != null && tr.exitPrice > 0
                          ? formatUsd(tr.exitPrice, priceDigits(tr.exitPrice))
                          : "—"}
                      </td>
                      <td
                        className={`px-2 py-1.5 text-right font-mono font-bold ${
                          pnl == null ? "text-zinc-500" : pnl >= 0 ? "text-emerald-400" : "text-red-400"
                        }`}
                      >
                        {pnl != null ? `${pnl >= 0 ? "+" : ""}${pnl.toFixed(2)}%` : "—"}
                      </td>
                      <td className="px-3 py-1.5 text-right text-zinc-400">
                        {tr.closeReason || (tr.status === "failed" ? "Rechazada" : "Cerrada")}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ))}
      </div>
    </div>
  );
}
