"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { BrokerAccountPublic, BrokerStatus } from "@/lib/api";
import {
  DEFAULT_SCRIPTS,
  indicatorCategoryLabel,
  normalizeIndicatorCategory,
  type IndicatorScript,
} from "@/lib/indicatorScript";
import { formatMarketPair } from "@/lib/markets";
import { formatUsd } from "@/modules/trading/types";

export const INDICATOR_DRAG_MIME = "application/x-orion-indicator";

export interface DragIndicatorPayload {
  kind: "script" | "template";
  id: string;
}

interface MarketOrderDrawerProps {
  rightTab: "order" | "indicators";
  onTabChange: (tab: "order" | "indicators") => void;
  onCloseDrawer: () => void;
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
  scripts: IndicatorScript[];
  inspectedIndicator?: DragIndicatorPayload | null;
  onInspectIndicator: (payload: DragIndicatorPayload) => void;
}

const BROKER_OPTIONS = [
  { id: "binance", label: "Binance", short: "Binance" },
  { id: "bybit", label: "Bybit", short: "Bybit" },
  { id: "mt5", label: "MetaTrader 5", short: "MT5" },
] as const;

const CRYPTO_QTY_PRESETS = ["0.01", "0.05", "0.1", "0.5"];
const MT5_LOT_PRESETS = ["0.01", "0.05", "0.10", "0.50"];

export default function MarketOrderDrawer({
  rightTab,
  onTabChange,
  onCloseDrawer,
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
  scripts,
  inspectedIndicator,
  onInspectIndicator,
}: MarketOrderDrawerProps) {
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [showRiskControls, setShowRiskControls] = useState(() => Boolean(sl || tp));
  const [indicatorQuery, setIndicatorQuery] = useState("");
  const accountMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (sl || tp) setShowRiskControls(true);
  }, [sl, tp]);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    }
    if (accountMenuOpen) {
      document.addEventListener("mousedown", handleOutsideClick);
      return () => document.removeEventListener("mousedown", handleOutsideClick);
    }
  }, [accountMenuOpen]);

  const selectedAccount = brokerAccounts.find((a) => a.id === selectedAccountId);
  const baseAsset = formatMarketPair(selectedSymbol).split("/")[0] || selectedSymbol;
  const qtyNum = Number(qty);
  const estimatedUsd =
    !isMt5Pair && livePrice > 0 && Number.isFinite(qtyNum) && qtyNum > 0
      ? qtyNum * livePrice
      : 0;
  const presets = isMt5Pair ? MT5_LOT_PRESETS : CRYPTO_QTY_PRESETS;
  const hasRiskValues = Boolean(sl.trim() || tp.trim());

  const activeScripts = useMemo(
    () => scripts.filter((s) => s.enabled && !s.blocked),
    [scripts]
  );

  // Combinar scripts del usuario + plantillas base que todavía no estén en su lista
  const indicatorCatalog = useMemo(() => {
    const q = indicatorQuery.trim().toLowerCase();
    const existingIds = new Set(scripts.map((s) => s.id));
    const existingNames = new Set(scripts.map((s) => s.name.trim().toLowerCase()));

    const missingTemplates = DEFAULT_SCRIPTS.filter(
      (tpl) => !existingIds.has(tpl.id) && !existingNames.has(tpl.name.trim().toLowerCase())
    );

    const items: Array<{
      kind: "script" | "template";
      id: string;
      name: string;
      categoryLabel: string;
      enabled: boolean;
      blocked: boolean;
    }> = [
      ...scripts.map((s) => ({
        kind: "script" as const,
        id: s.id,
        name: s.name,
        categoryLabel: indicatorCategoryLabel(
          normalizeIndicatorCategory(s.category, s.name, s.source),
          s.name,
          s.source
        ),
        enabled: Boolean(s.enabled && !s.blocked),
        blocked: Boolean(s.blocked),
      })),
      ...missingTemplates.map((tpl) => ({
        kind: "template" as const,
        id: tpl.id,
        name: tpl.name,
        categoryLabel: indicatorCategoryLabel(tpl.category, tpl.name, tpl.source),
        enabled: false,
        blocked: false,
      })),
    ];

    if (!q) return items;
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(q) || item.categoryLabel.toLowerCase().includes(q)
    );
  }, [scripts, indicatorQuery]);

  function startDrag(e: React.DragEvent, payload: DragIndicatorPayload) {
    e.dataTransfer.setData(INDICATOR_DRAG_MIME, JSON.stringify(payload));
    e.dataTransfer.effectAllowed = "copy";
  }

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col bg-[#08080a]">
      {/* Header tabs (aligned h-10 with topbar and Markets header) — ONLY 2 clean tabs */}
      <div className="flex h-10 items-center justify-between border-b border-white/10 px-2.5 shrink-0">
        <div className="flex h-full items-center gap-1">
          <button
            type="button"
            onClick={() => onTabChange("order")}
            className={`relative flex h-full items-center px-2 text-[11px] font-semibold uppercase tracking-wider transition ${
              rightTab === "order" ? "text-white" : "text-zinc-500 hover:text-zinc-300"
            }`}
          >
            Orden
            {rightTab === "order" && (
              <span className="absolute inset-x-1.5 bottom-0 h-[2px] rounded-full bg-gold" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onTabChange("indicators")}
            className={`relative flex h-full items-center gap-1.5 px-2 text-[11px] font-semibold uppercase tracking-wider transition ${
              rightTab === "indicators" ? "text-white" : "text-zinc-500 hover:text-zinc-300"
            }`}
          >
            <span>Indicadores</span>
            {activeScripts.length > 0 && (
              <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-gold/15 px-1 text-[10px] font-bold text-gold">
                {activeScripts.length}
              </span>
            )}
            {rightTab === "indicators" && (
              <span className="absolute inset-x-1.5 bottom-0 h-[2px] rounded-full bg-gold" />
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={onCloseDrawer}
          className="flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-semibold text-zinc-500 transition hover:text-white"
          aria-label="Ocultar panel derecho"
          title="Ocultar panel derecho"
        >
          <span>Ocultar</span>
          <span className="text-xs">›</span>
        </button>
      </div>

      {rightTab === "order" ? (
        <div className="flex-1 overflow-y-auto scrollbar-none px-3.5 py-4 pr-9 space-y-5">
          {/* 1. Par y precio en una sola línea limpia */}
          <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-white/[0.07]">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-[16px] font-bold tracking-tight text-white">
                {formatMarketPair(selectedSymbol)}
              </h2>
              <span
                title={isAccountConnected ? "Cuenta conectada" : "Sin cuenta conectada"}
                className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                  isAccountConnected ? "bg-emerald-400" : "bg-zinc-600"
                }`}
              />
            </div>
            <div className="font-mono text-sm font-bold text-white tabular-nums">
              {livePrice > 0 ? `$${formatUsd(livePrice, digits)}` : "—"}
            </div>
          </div>

          {/* 2. Selector Comprar / Vender */}
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-white/[0.04] p-1">
            <button
              type="button"
              onClick={() => onSideChange("buy")}
              className={`rounded-lg py-2 text-xs font-bold uppercase tracking-wider transition ${
                ticketSide === "buy"
                  ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40"
                  : "text-zinc-500 hover:text-zinc-300"
              }`}
            >
              Comprar
            </button>
            <button
              type="button"
              onClick={() => onSideChange("sell")}
              className={`rounded-lg py-2 text-xs font-bold uppercase tracking-wider transition ${
                ticketSide === "sell"
                  ? "bg-red-500/20 text-red-300 ring-1 ring-red-500/40"
                  : "text-zinc-500 hover:text-zinc-300"
              }`}
            >
              Vender
            </button>
          </div>

          {/* 3. Cantidad + total estimado en un solo bloque */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                {isMt5Pair ? "Lotes" : "Cantidad"}
              </label>
              {estimatedUsd > 0 && (
                <span className="font-mono text-[11px] font-medium text-zinc-300 tabular-nums">
                  ≈ ${formatUsd(estimatedUsd, 2)}
                </span>
              )}
            </div>

            <div className="relative flex items-center">
              <input
                type="number"
                step="any"
                min="0"
                value={qty}
                onChange={(e) => onQtyChange(e.target.value)}
                placeholder={isMt5Pair ? "0.10" : "0.01"}
                className="w-full border-b border-white/15 bg-transparent py-1.5 pr-12 font-mono text-lg font-bold text-white outline-none transition focus:border-gold"
              />
              <span className="pointer-events-none absolute right-0 font-mono text-[11px] font-semibold uppercase text-zinc-500">
                {isMt5Pair ? "LOT" : baseAsset}
              </span>
            </div>

            <div className="grid grid-cols-4 gap-1.5 pt-0.5">
              {presets.map((preset) => {
                const active = qty === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => onQtyChange(preset)}
                    className={`rounded-lg py-1 font-mono text-[11px] font-medium transition ${
                      active
                        ? "bg-gold/15 text-gold ring-1 ring-gold/35"
                        : "bg-white/[0.03] text-zinc-400 hover:bg-white/[0.06] hover:text-white"
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Broker en una línea compacta */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                Broker
              </span>
              {selectedAccount && (
                <span className="max-w-[130px] truncate text-[10px] text-emerald-400/90">
                  {selectedAccount.accountName}
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {BROKER_OPTIONS.map((option) => {
                const active = selectedBroker === option.id;
                const accountConnectedHere = active && isAccountConnected;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => onBrokerChange(option.id)}
                    className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-semibold transition ${
                      active
                        ? "bg-gold/15 text-gold ring-1 ring-gold/35"
                        : "bg-white/[0.03] text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200"
                    }`}
                  >
                    {accountConnectedHere && (
                      <span className="h-1.5 w-1.5 rounded-full shrink-0 bg-emerald-400" />
                    )}
                    <span>{option.short}</span>
                  </button>
                );
              })}
            </div>

            {/* Selector de cuenta solo si hay más de una cuenta vinculada en ese broker */}
            {brokerAccounts.length > 1 && (
              <div className="relative pt-1" ref={accountMenuRef}>
                <button
                  type="button"
                  onClick={() => setAccountMenuOpen((prev) => !prev)}
                  className={`flex w-full items-center justify-between gap-2 border-b py-1.5 text-left text-xs transition ${
                    accountMenuOpen
                      ? "border-gold text-white"
                      : "border-white/12 text-zinc-300 hover:border-white/25"
                  }`}
                >
                  <span className="truncate font-medium">
                    {selectedAccount ? selectedAccount.accountName : "Elegir cuenta"}
                  </span>
                  <svg
                    className={`h-3.5 w-3.5 shrink-0 text-zinc-400 transition-transform ${
                      accountMenuOpen ? "rotate-180 text-gold" : ""
                    }`}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </button>

                {accountMenuOpen && (
                  <div className="absolute left-0 right-0 top-full z-30 mt-1 overflow-hidden rounded-lg border border-white/10 bg-[#111114] py-1 shadow-xl shadow-black/80">
                    {brokerAccounts.map((acc) => {
                      const isSelected = acc.id === selectedAccountId;
                      return (
                        <button
                          key={acc.id}
                          type="button"
                          onClick={() => {
                            onAccountChange(acc.id);
                            setAccountMenuOpen(false);
                          }}
                          className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition ${
                            isSelected
                              ? "text-gold"
                              : "text-zinc-300 hover:bg-white/[0.04] hover:text-white"
                          }`}
                        >
                          <span className="truncate font-medium">{acc.accountName}</span>
                          <span className="shrink-0 text-[10px] text-zinc-500">
                            {acc.status === "connected" ? "Activa" : "Pendiente"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 5. Protección SL / TP desplegable (opcional, no estorba si no se usa) */}
          <div className="border-t border-white/[0.07] pt-3">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowRiskControls((v) => !v)}
                className="flex items-center gap-2 text-[11px] font-medium text-zinc-400 transition hover:text-white"
              >
                <span
                  className={`flex h-4 w-4 items-center justify-center rounded border text-[10px] transition ${
                    showRiskControls || hasRiskValues
                      ? "border-gold/50 bg-gold/15 text-gold"
                      : "border-white/15 text-zinc-500"
                  }`}
                >
                  {showRiskControls ? "−" : "+"}
                </span>
                <span>Stop Loss / Take Profit</span>
              </button>

              {hasRiskValues && (
                <button
                  type="button"
                  onClick={() => {
                    onSlChange("");
                    onTpChange("");
                  }}
                  className="text-[10px] text-zinc-500 transition hover:text-zinc-200"
                >
                  Limpiar
                </button>
              )}
            </div>

            {showRiskControls && (
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="flex items-center justify-between text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                    <span>Stop Loss</span>
                    <span className="h-1.5 w-1.5 rounded-full bg-red-500/80" />
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={sl}
                    onChange={(e) => onSlChange(e.target.value)}
                    placeholder="Precio"
                    className="w-full border-b border-white/12 bg-transparent py-1 font-mono text-xs text-white placeholder:text-zinc-600 outline-none transition focus:border-red-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="flex items-center justify-between text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                    <span>Take Profit</span>
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500/80" />
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={tp}
                    onChange={(e) => onTpChange(e.target.value)}
                    placeholder="Precio"
                    className="w-full border-b border-white/12 bg-transparent py-1 font-mono text-xs text-white placeholder:text-zinc-600 outline-none transition focus:border-emerald-500"
                  />
                </div>
              </div>
            )}
          </div>

          {/* 6. Acción principal directa */}
          <div className="pt-1">
            {canOperateAccount ? (
              <button
                type="button"
                onClick={onSubmitOrder}
                disabled={isSubmittingOrder}
                className={`w-full rounded-xl py-3 text-xs font-bold uppercase tracking-wider transition disabled:opacity-40 ${
                  ticketSide === "buy"
                    ? "bg-emerald-600 text-white shadow-[0_0_24px_rgba(16,185,129,0.2)] hover:bg-emerald-500"
                    : "bg-red-600 text-white shadow-[0_0_24px_rgba(239,68,68,0.2)] hover:bg-red-500"
                }`}
              >
                {isSubmittingOrder
                  ? "Enviando orden..."
                  : `${ticketSide === "buy" ? "Comprar" : "Vender"} ${qty || "0"} ${
                      isMt5Pair ? "LOT" : baseAsset
                    }`}
              </button>
            ) : (
              <div className="space-y-2">
                <Link
                  href="/cuentas"
                  className="block w-full rounded-xl border border-gold/40 bg-gold/12 py-3 text-center text-xs font-bold uppercase tracking-wider text-gold transition hover:bg-gold/20"
                >
                  Conectar broker
                </Link>
                <p className="text-center text-[10px] text-zinc-500">
                  Vincula tu cuenta en Conexiones para operar
                </p>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* INDICADORES TAB — Drag to apply onto chart, Click to open source code from bottom */
        <div className="flex-1 overflow-y-auto scrollbar-none px-3.5 py-3.5 pr-8 space-y-3.5">
          <div className="space-y-1">
            <h2 className="text-xs font-bold uppercase tracking-wider text-white">
              Indicadores · {formatMarketPair(selectedSymbol)}
            </h2>
            <p className="text-[11px] text-zinc-500">
              Arrastra sobre la gráfica para agregar. Haz clic para ver el código fuente.
            </p>
          </div>

          {/* Search input */}
          <div className="relative">
            <svg
              className="pointer-events-none absolute left-0 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
            <input
              type="text"
              value={indicatorQuery}
              onChange={(e) => setIndicatorQuery(e.target.value)}
              placeholder="Buscar indicador (EMA, RSI, MACD...)"
              className="w-full border-b border-white/15 bg-transparent py-1.5 pl-6 pr-6 text-xs text-white placeholder:text-zinc-500 outline-none transition focus:border-gold"
            />
            {indicatorQuery && (
              <button
                type="button"
                onClick={() => setIndicatorQuery("")}
                className="absolute right-0 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white"
                aria-label="Limpiar búsqueda"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>

          {/* Indicator list (drag-only to apply on chart, click to view/edit source code at bottom) */}
          {indicatorCatalog.length === 0 ? (
            <p className="py-6 text-center text-xs text-zinc-500">
              No se encontraron indicadores para “{indicatorQuery}”.
            </p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {indicatorCatalog.map((item) => {
                const isInspected =
                  inspectedIndicator?.kind === item.kind && inspectedIndicator?.id === item.id;
                return (
                  <div
                    key={`${item.kind}-${item.id}`}
                    draggable={!item.blocked}
                    onDragStart={(e) => startDrag(e, { kind: item.kind, id: item.id })}
                    onClick={() => onInspectIndicator({ kind: item.kind, id: item.id })}
                    title={
                      item.blocked
                        ? "Indicador bloqueado"
                        : "Arrastra a la gráfica para aplicar · Clic para ver código fuente"
                    }
                    className={`group flex items-center justify-between gap-2.5 py-2.5 transition ${
                      item.blocked
                        ? "opacity-40 cursor-not-allowed"
                        : isInspected
                          ? "cursor-grab bg-gold/[0.06] -mx-2 px-2 rounded-lg active:cursor-grabbing"
                          : "cursor-grab active:cursor-grabbing hover:bg-white/[0.02]"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {/* Subtle drag grip icon */}
                      <svg
                        className="h-3.5 w-3.5 shrink-0 text-zinc-600 transition group-hover:text-zinc-400"
                        viewBox="0 0 16 16"
                        fill="currentColor"
                      >
                        <circle cx="5.5" cy="4" r="1.1" />
                        <circle cx="10.5" cy="4" r="1.1" />
                        <circle cx="5.5" cy="8" r="1.1" />
                        <circle cx="10.5" cy="8" r="1.1" />
                        <circle cx="5.5" cy="12" r="1.1" />
                        <circle cx="10.5" cy="12" r="1.1" />
                      </svg>
                      <div className="min-w-0">
                        <div
                          className={`truncate text-xs font-semibold ${
                            item.enabled || isInspected
                              ? "text-gold"
                              : "text-zinc-200 group-hover:text-white"
                          }`}
                        >
                          {item.name}
                        </div>
                        <div className="text-[10px] text-zinc-500">{item.categoryLabel}</div>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 text-[10px] font-semibold uppercase tracking-wider ${
                        item.blocked
                          ? "text-red-400"
                          : item.enabled
                            ? "text-emerald-400"
                            : "text-zinc-500 group-hover:text-gold"
                      }`}
                    >
                      {item.blocked ? "Bloqueado" : item.enabled ? "Activo" : "Arrastrar"}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Link to full Indicators editor */}
          <div className="border-t border-white/[0.07] pt-3">
            <Link
              href="/indicadores"
              className="flex items-center justify-between text-xs font-semibold text-zinc-400 transition hover:text-gold"
            >
              <span>Crear o editar scripts</span>
              <span>→</span>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
