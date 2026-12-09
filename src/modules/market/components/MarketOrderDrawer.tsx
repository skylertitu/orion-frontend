"use client";

import Link from "next/link";
import type { BrokerAccountPublic, BrokerStatus, TradeOrderRecord } from "@/lib/api";
import { formatMarketPair } from "@/lib/markets";
import { formatUsd, priceDigits, type EnginePosition } from "@/modules/trading/types";

interface MarketOrderDrawerProps {
  rightTab: "order" | "positions" | "orders";
  onTabChange: (tab: "order" | "positions" | "orders") => void;
  onCloseDrawer: () => void;
  accountMode: string;
  selectedBroker: string;
  onBrokerChange: (broker: string) => void;
  brokers: BrokerStatus[];
  isAccountConnected: boolean;
  brokerAccounts: BrokerAccountPublic[];
  selectedAccountId: number | "";
  onAccountChange: (id: number | "") => void;
  ticketSide: "buy" | "sell";
  onSideChange: (side: "buy" | "sell") => void;
  selectedSymbol: string;
  isMt5Pair: boolean;
  qty: string;
  onQtyChange: (val: string) => void;
  sl: string;
  onSlChange: (val: string) => void;
  tp: string;
  onTpChange: (val: string) => void;
  livePrice: number;
  digits: number;
  canOperateAccount: boolean;
  isSubmittingOrder: boolean;
  onSubmitOrder: () => void;
  positions: EnginePosition[];
  trades: TradeOrderRecord[];
  onRefreshTrades: () => void;
  openPnl: number;
  closingTicket: string | number | null;
  onClosePosition: (broker: string, ticket: string | number) => void;
}

export default function MarketOrderDrawer({
  rightTab,
  onTabChange,
  onCloseDrawer,
  accountMode,
  selectedBroker,
  onBrokerChange,
  brokers,
  isAccountConnected,
  brokerAccounts,
  selectedAccountId,
  onAccountChange,
  ticketSide,
  onSideChange,
  selectedSymbol,
  isMt5Pair,
  qty,
  onQtyChange,
  sl,
  onSlChange,
  tp,
  onTpChange,
  livePrice,
  digits,
  canOperateAccount,
  isSubmittingOrder,
  onSubmitOrder,
  positions,
  trades,
  onRefreshTrades,
  openPnl,
  closingTicket,
  onClosePosition,
}: MarketOrderDrawerProps) {
  return (
    <div className="flex h-full min-h-0 flex-1 flex-col bg-[#0a0a0a]">
      <div className="flex items-center justify-between border-b border-white/10 px-3 py-2 shrink-0">
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => onTabChange("order")}
            className={`rounded-lg px-2 py-1 text-[11px] font-bold transition uppercase tracking-wider ${
              rightTab === "order" ? "bg-white/10 text-white" : "text-zinc-500 hover:text-white"
            }`}
          >
            Orden
          </button>
          <button
            type="button"
            onClick={() => onTabChange("positions")}
            className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition uppercase tracking-wider ${
              rightTab === "positions" ? "bg-white/10 text-white" : "text-zinc-500 hover:text-white"
            }`}
          >
            <span>Posiciones</span>
            {positions.length > 0 && (
              <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-500/20 px-1 text-[10px] font-bold text-emerald-400">
                {positions.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => onTabChange("orders")}
            className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition uppercase tracking-wider ${
              rightTab === "orders" ? "bg-white/10 text-white" : "text-zinc-500 hover:text-white"
            }`}
          >
            <span>Órdenes</span>
            {trades.length > 0 && (
              <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-gold/20 px-1 text-[10px] font-bold text-gold">
                {trades.length}
              </span>
            )}
          </button>
        </div>
        <button
          type="button"
          onClick={onCloseDrawer}
          className="flex h-6 w-6 items-center justify-center rounded text-xs text-zinc-500 hover:text-white"
          aria-label="Ocultar panel"
          title="Ocultar panel"
        >
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      {rightTab === "order" ? (
        <div className="flex-1 overflow-y-auto scrollbar-none p-4 space-y-4">
          <div className="rounded-2xl border border-zinc-800/80 bg-zinc-950 p-5 space-y-4">
            <div>
              <h2 className="font-bold text-white text-base">Nueva orden</h2>
              <p className="text-[11px] text-zinc-500 mt-0.5">
                {accountMode === "DEMO"
                  ? "DEMO: precios reales, la orden no sale al exchange."
                  : "REAL: esta orden sale directamente a tu broker conectado."}
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs text-zinc-500">Broker</label>
              <select
                value={selectedBroker}
                onChange={(e) => onBrokerChange(e.target.value)}
                className="w-full appearance-none border-b border-zinc-700/80 bg-transparent py-1.5 text-sm font-semibold text-white outline-none focus:border-emerald-500 [color-scheme:dark]"
              >
                <option value="binance" className="bg-zinc-900">Binance</option>
                <option value="bybit" className="bg-zinc-900">Bybit</option>
                <option value="mt5" className="bg-zinc-900">MetaTrader 5</option>
              </select>
              <p className="mt-1 text-[11px] text-zinc-600">
                {brokers.find((b) => b.id === selectedBroker)?.message ||
                  (isAccountConnected ? "Conexión activa y respondiendo." : "Sin cuenta lista o conectada.")}
              </p>
            </div>

            {brokerAccounts.length > 0 && (
              <div>
                <label className="mb-1 block text-xs text-zinc-500">Cuenta</label>
                <select
                  value={selectedAccountId}
                  onChange={(e) => onAccountChange(e.target.value ? Number(e.target.value) : "")}
                  className="w-full appearance-none border-b border-zinc-700/80 bg-transparent py-1.5 text-xs text-white outline-none focus:border-emerald-500 [color-scheme:dark]"
                >
                  {brokerAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id} className="bg-zinc-900">
                      {acc.accountName} · {(acc.executionMode || "demo").toUpperCase()} · {acc.status}
                      {acc.isPrimary ? " (principal)" : ""}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => onSideChange("buy")}
                className={`flex-1 rounded-xl py-2.5 text-sm font-bold transition ${
                  ticketSide === "buy"
                    ? "bg-[#059669] text-white shadow-md shadow-emerald-950/40"
                    : "bg-zinc-800 text-zinc-400 hover:text-white"
                }`}
              >
                Comprar
              </button>
              <button
                type="button"
                onClick={() => onSideChange("sell")}
                className={`flex-1 rounded-xl py-2.5 text-sm font-bold transition ${
                  ticketSide === "sell"
                    ? "bg-[#dc2626] text-white shadow-md shadow-red-950/40"
                    : "bg-zinc-800 text-zinc-400 hover:text-white"
                }`}
              >
                Vender
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs text-zinc-500">Par</label>
              <div className="border-b border-zinc-700/80 py-1.5 font-bold text-sm text-white">
                {formatMarketPair(selectedSymbol)}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs text-zinc-500">
                {isMt5Pair ? "Lotes" : "Cantidad"}
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={qty}
                onChange={(e) => onQtyChange(e.target.value)}
                placeholder={isMt5Pair ? "0.10" : "0.001"}
                className="w-full border-b border-zinc-700/80 bg-transparent py-1.5 font-mono text-sm text-white outline-none focus:border-emerald-500"
              />
              {!isMt5Pair && livePrice > 0 && Number(qty) > 0 && (
                <p className="mt-1 text-[11px] text-zinc-500">
                  ≈ ${formatUsd(Number(qty) * livePrice, 2)} USDT al precio actual
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs text-zinc-500">Stop loss</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={sl}
                  onChange={(e) => onSlChange(e.target.value)}
                  placeholder="Opcional"
                  className="w-full border-b border-zinc-700/80 bg-transparent py-1.5 font-mono text-sm text-white outline-none focus:border-red-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-zinc-500">Take profit</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={tp}
                  onChange={(e) => onTpChange(e.target.value)}
                  placeholder="Opcional"
                  className="w-full border-b border-zinc-700/80 bg-transparent py-1.5 font-mono text-sm text-white outline-none focus:border-emerald-400"
                />
              </div>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5 text-xs text-zinc-300">
              Vas a{" "}
              <span className={ticketSide === "buy" ? "font-bold text-emerald-400" : "font-bold text-red-400"}>
                {ticketSide === "buy" ? "COMPRAR" : "VENDER"}
              </span>{" "}
              — {formatMarketPair(selectedSymbol)} en{" "}
              <span className="font-semibold text-white">
                {selectedBroker === "mt5" ? "MetaTrader 5" : selectedBroker === "bybit" ? "Bybit" : "Binance"}
              </span>
              {livePrice > 0 ? ` @ $${formatUsd(livePrice, digits)}.` : "."}
            </div>

            {canOperateAccount ? (
              <button
                type="button"
                onClick={onSubmitOrder}
                disabled={isSubmittingOrder}
                className={`w-full rounded-xl py-3 text-sm font-bold transition disabled:opacity-40 ${
                  ticketSide === "buy"
                    ? "bg-emerald-600 text-white hover:bg-emerald-500 shadow-lg shadow-emerald-950/40"
                    : "bg-red-600 text-white hover:bg-red-500 shadow-lg shadow-red-950/40"
                }`}
              >
                {isSubmittingOrder
                  ? "Enviando al broker..."
                  : ticketSide === "buy"
                    ? `Comprar ${formatMarketPair(selectedSymbol)} (${accountMode})`
                    : `Vender ${formatMarketPair(selectedSymbol)} (${accountMode})`}
              </button>
            ) : (
              <Link
                href="/cuentas"
                className="block w-full rounded-xl border border-amber-500/40 bg-amber-500/10 py-3 text-center text-sm font-bold text-amber-300 hover:bg-amber-500/20 transition"
              >
                Conectar cuenta REAL en Cuentas →
              </Link>
            )}
          </div>
        </div>
      ) : rightTab === "positions" ? (
        <div className="flex-1 overflow-y-auto scrollbar-none p-4 space-y-3">
          <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3 flex items-center justify-between">
            <div>
              <div className="text-[10px] uppercase font-bold tracking-wider text-zinc-500">
                P&amp;L Total Abierto
              </div>
              <div className={`font-mono text-lg font-black ${openPnl >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                {openPnl >= 0 ? "+" : ""}${formatUsd(openPnl, 2)}
              </div>
            </div>
            <span className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-0.5 font-mono text-xs text-zinc-300">
              {positions.length} {positions.length === 1 ? "activa" : "activas"}
            </span>
          </div>

          {positions.length === 0 ? (
            <div className="rounded-2xl border border-zinc-800/80 bg-zinc-950 p-6 text-center text-xs text-zinc-500">
              <p>No hay posiciones abiertas actualmente.</p>
              <button
                type="button"
                onClick={() => onTabChange("order")}
                className="mt-3 text-emerald-400 font-semibold hover:underline"
              >
                Crear nueva orden →
              </button>
            </div>
          ) : (
            positions.map((pos) => {
              const pDigits = priceDigits(pos.currentPrice || pos.openPrice);
              return (
                <div
                  key={`${pos.broker}-${pos.ticket}`}
                  className="rounded-xl border border-zinc-800 bg-zinc-950 p-3.5 space-y-2 hover:border-zinc-700 transition"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-white text-sm">{formatMarketPair(pos.symbol)}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                          pos.side === "buy"
                            ? "border border-emerald-500/30 bg-emerald-500/15 text-emerald-400"
                            : "border border-red-500/30 bg-red-500/15 text-red-400"
                        }`}
                      >
                        {pos.side === "buy" ? "COMPRA" : "VENTA"}
                      </span>
                    </div>
                    <span className="text-[10px] uppercase text-zinc-500 font-mono">{pos.broker}</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs font-mono text-zinc-400">
                    <div>
                      <span className="text-[10px] text-zinc-600 block">Entrada:</span>
                      <span className="text-zinc-300">${formatUsd(pos.openPrice, pDigits)}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-zinc-600 block">Actual:</span>
                      <span className="text-white">${formatUsd(pos.currentPrice, pDigits)}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-zinc-600 block">Cantidad:</span>
                      <span className="text-zinc-300">{pos.lot ? `${pos.lot} lot` : pos.quantity}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-zinc-600 block">P&amp;L:</span>
                      <span className={`font-bold ${pos.profit >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                        {pos.profit >= 0 ? "+" : ""}${formatUsd(pos.profit, 2)}
                      </span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-zinc-800/80 flex items-center justify-between">
                    <span className="text-[10px] text-zinc-600 font-mono">
                      {pos.ticket ? `#${pos.ticket}` : ""}
                    </span>
                    <button
                      type="button"
                      disabled={closingTicket === pos.ticket}
                      onClick={() => onClosePosition(pos.broker, pos.ticket)}
                      className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1 text-[11px] font-bold text-red-400 hover:bg-red-500/20 disabled:opacity-40 transition"
                    >
                      {closingTicket === pos.ticket ? "Cerrando..." : "Cerrar"}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto scrollbar-none p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-white">
                Órdenes ejecutadas
              </div>
              <div className="text-[10px] text-zinc-500">
                Automáticas (Bot 24/7, TradingView) y manuales
              </div>
            </div>
            <button
              type="button"
              onClick={onRefreshTrades}
              className="rounded-lg border border-white/10 px-2.5 py-1 text-[10px] font-semibold text-zinc-300 transition hover:border-white/25 hover:text-white"
            >
              Actualizar
            </button>
          </div>

          {trades.length === 0 ? (
            <div className="py-8 text-center text-xs text-zinc-500">
              Aún no hay órdenes registradas. Cuando el bot 24/7, TradingView o tú envíes una orden aparecerá aquí automáticamente.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.07]">
              {trades.map((tr) => {
                const pDigits = priceDigits(tr.entryPrice || 1);
                const srcLabel =
                  tr.source === "bot"
                    ? "BOT 24/7"
                    : tr.source === "tradingview"
                      ? "TRADINGVIEW"
                      : "MANUAL";
                const srcCls =
                  tr.source === "bot"
                    ? "bg-gold/15 text-gold"
                    : tr.source === "tradingview"
                      ? "bg-sky-500/15 text-sky-400"
                      : "bg-white/[0.06] text-zinc-400";
                const pnlPct = tr.pnlPct != null ? tr.pnlPct * 100 : null;

                return (
                  <div key={tr.id} className="py-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-bold text-white text-xs truncate">
                          {formatMarketPair(tr.symbol)}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                            tr.side === "buy"
                              ? "bg-emerald-500/15 text-emerald-400"
                              : "bg-red-500/15 text-red-400"
                          }`}
                        >
                          {tr.side === "buy" ? "COMPRA" : "VENTA"}
                        </span>
                        <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${srcCls}`}>
                          {srcLabel}
                        </span>
                      </div>
                      <span
                        className={`text-[10px] font-semibold ${
                          tr.status === "open"
                            ? "text-emerald-400"
                            : tr.status === "failed"
                              ? "text-red-400"
                              : "text-zinc-400"
                        }`}
                      >
                        {tr.status === "open" ? "Abierta" : tr.status === "failed" ? "Fallida" : "Cerrada"}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-zinc-400">
                      <span>
                        {tr.lot != null ? `${tr.lot} lot` : tr.quantity ?? "—"} @{" "}
                        <span className="text-zinc-200">
                          {tr.entryPrice > 0 ? `$${formatUsd(tr.entryPrice, pDigits)}` : "—"}
                        </span>
                      </span>
                      {pnlPct != null && (
                        <span className={pnlPct >= 0 ? "font-bold text-emerald-400" : "font-bold text-red-400"}>
                          {pnlPct >= 0 ? "+" : ""}
                          {pnlPct.toFixed(2)}%
                        </span>
                      )}
                    </div>

                    {(tr.sl != null || tr.tp != null) && (
                      <div className="text-[10px] font-mono text-zinc-500">
                        SL: {tr.sl ?? "—"} · TP: {tr.tp ?? "—"}
                      </div>
                    )}

                    <div className="flex items-center justify-between text-[10px] text-zinc-500">
                      <span className="uppercase">
                        {tr.broker}
                        {tr.ticket ? ` · #${tr.ticket}` : ""}
                      </span>
                      <span className="font-mono">
                        {new Date(tr.openedAt).toLocaleString("es", {
                          month: "short",
                          day: "2-digit",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>

                    {tr.status === "failed" && (tr.error || tr.closeReason) && (
                      <p className="text-[10px] text-red-400">{tr.error || tr.closeReason}</p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
