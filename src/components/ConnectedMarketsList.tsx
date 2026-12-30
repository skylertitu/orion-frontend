"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { BrokerAccountPublic } from "@/lib/api";
import type { PairMarketStatus } from "@/lib/binance";
import {
  ALL_ORION_MARKETS,
  formatMarketPair,
  type MarketCategory,
  type OrionMarket,
} from "@/lib/markets";

interface ConnectedMarketsListProps {
  accounts: BrokerAccountPublic[];
  marketStatuses: PairMarketStatus[];
  loadingStatuses: boolean;
  searchQuery: string;
  onConnectBroker: (brokerId: string) => void;
}

type CategoryFilter = "all" | MarketCategory;

const CATEGORY_LABELS: Record<MarketCategory, string> = {
  crypto: "Cripto",
  forex: "Forex",
  commodities: "Metales",
  indices: "Índices",
  synthetics: "Sintéticos",
};

interface ResolvedMarket {
  market: OrionMarket;
  pairLabel: string;
  connected: boolean;
  pausedReason?: string;
  activeBrokers: string[];
  feedLabel: string;
}

export default function ConnectedMarketsList({
  accounts,
  marketStatuses,
  loadingStatuses,
  searchQuery,
  onConnectBroker,
}: ConnectedMarketsListProps) {
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [showUnavailable, setShowUnavailable] = useState(false);

  const statusMap = useMemo(
    () => new Map(marketStatuses.map((s) => [s.symbol, s])),
    [marketStatuses]
  );

  const hasBinanceAccount = useMemo(
    () => accounts.some((a) => a.brokerId === "binance" && a.status === "connected"),
    [accounts]
  );
  const hasBybitAccount = useMemo(
    () => accounts.some((a) => a.brokerId === "bybit" && a.status === "connected"),
    [accounts]
  );
  const hasMt5Account = useMemo(
    () => accounts.some((a) => a.brokerId === "mt5" && a.status === "connected"),
    [accounts]
  );
  const hasCryptoBrokerConnected = hasBinanceAccount || hasBybitAccount;

  const resolved = useMemo<ResolvedMarket[]>(() => {
    return ALL_ORION_MARKETS.map((market) => {
      const pairLabel = formatMarketPair(market.symbol);

      if (market.category === "crypto") {
        const st = statusMap.get(market.symbol);
        const tradingOk = st ? st.trading : true;
        const activeBrokers: string[] = [];
        if (hasBinanceAccount) activeBrokers.push("Binance");
        if (hasBybitAccount) activeBrokers.push("Bybit");
        if (activeBrokers.length === 0) activeBrokers.push("Binance");

        return {
          market,
          pairLabel,
          connected: tradingOk,
          pausedReason: tradingOk ? undefined : st?.reason || "Pausado en exchange",
          activeBrokers,
          feedLabel: hasCryptoBrokerConnected ? "Ejecución real activa" : "Solo datos en vivo",
        };
      }

      return {
        market,
        pairLabel,
        connected: hasMt5Account,
        pausedReason: hasMt5Account ? undefined : "Requiere conectar MetaTrader 5",
        activeBrokers: ["MT5"],
        feedLabel: hasMt5Account ? "Puente MT5 activo" : "MT5 sin conectar",
      };
    });
  }, [statusMap, hasBinanceAccount, hasBybitAccount, hasMt5Account]);

  const connectedCount = useMemo(
    () => resolved.filter((r) => r.connected).length,
    [resolved]
  );

  const mt5TotalCount = useMemo(
    () => resolved.filter((r) => r.market.category !== "crypto").length,
    [resolved]
  );

  const pausedCryptoCount = useMemo(
    () => resolved.filter((r) => r.market.category === "crypto" && !r.connected).length,
    [resolved]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return resolved.filter((item) => {
      if (!showUnavailable && !item.connected) return false;
      if (category !== "all" && item.market.category !== category) return false;
      if (!q) return true;
      return (
        item.market.symbol.toLowerCase().includes(q) ||
        item.pairLabel.toLowerCase().includes(q) ||
        item.market.name.toLowerCase().includes(q) ||
        CATEGORY_LABELS[item.market.category].toLowerCase().includes(q) ||
        item.activeBrokers.some((b) => b.toLowerCase().includes(q))
      );
    });
  }, [resolved, showUnavailable, category, searchQuery]);

  const countsByCategory = useMemo(() => {
    const base = resolved.filter((r) => showUnavailable || r.connected);
    return {
      all: base.length,
      crypto: base.filter((r) => r.market.category === "crypto").length,
      forex: base.filter((r) => r.market.category === "forex").length,
      commodities: base.filter((r) => r.market.category === "commodities").length,
      indices: base.filter((r) => r.market.category === "indices").length,
    };
  }, [resolved, showUnavailable]);

  return (
    <section className="space-y-4 pt-2">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-white/[0.08] pb-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
              Mercados conectados
            </h2>
            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-400">
              {loadingStatuses ? "..." : `${connectedCount} activos`}
            </span>
            {pausedCryptoCount > 0 && (
              <span className="rounded-full bg-white/[0.05] px-2 py-0.5 text-[10px] text-zinc-500">
                {pausedCryptoCount} pausado
              </span>
            )}
          </div>
          <p className="mt-1 text-[11px] text-zinc-500">
            {hasCryptoBrokerConnected || hasMt5Account
              ? "Mercados con datos en vivo y ejecución real habilitada en tus brokers conectados."
              : "Datos y gráficas en vivo desde Binance. Conecta una cuenta en Brokers para ejecutar órdenes reales."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!hasMt5Account && (
            <button
              type="button"
              onClick={() => onConnectBroker("mt5")}
              className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-400 transition hover:bg-emerald-500/20"
            >
              + Activar {mt5TotalCount} mercados MT5
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowUnavailable((prev) => !prev)}
            className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
              showUnavailable
                ? "border-gold/40 bg-gold/10 text-gold"
                : "border-white/10 text-zinc-400 hover:border-white/20 hover:text-white"
            }`}
          >
            {showUnavailable ? "Solo conectados" : "Ver también sin conectar"}
          </button>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            { id: "all", label: "Todos", count: countsByCategory.all },
            { id: "crypto", label: "Cripto", count: countsByCategory.crypto },
            { id: "forex", label: "Forex", count: countsByCategory.forex },
            { id: "commodities", label: "Metales", count: countsByCategory.commodities },
            { id: "indices", label: "Índices", count: countsByCategory.indices },
          ] as Array<{ id: CategoryFilter; label: string; count: number }>
        ).map((tab) => {
          const active = category === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategory(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                active
                  ? "bg-gold/15 text-gold"
                  : "bg-white/[0.03] text-zinc-400 hover:bg-white/[0.06] hover:text-white"
              }`}
            >
              <span>{tab.label}</span>
              <span className={`font-mono text-[10px] ${active ? "text-gold/80" : "text-zinc-600"}`}>
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Connected Markets List */}
      {filtered.length === 0 ? (
        <div className="py-8 text-center text-xs text-zinc-500">
          {searchQuery.trim()
            ? `No hay mercados que coincidan con “${searchQuery.trim()}”.`
            : "No hay mercados conectados en esta categoría."}
        </div>
      ) : (
        <div className="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3 divide-y divide-white/[0.06] sm:divide-y-0">
          {filtered.map(({ market, pairLabel, connected, pausedReason, activeBrokers, feedLabel }) => (
            <div
              key={market.symbol}
              className="flex items-center justify-between gap-3 border-b border-white/[0.06] py-2.5"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                    connected ? "bg-emerald-400" : "bg-zinc-600"
                  }`}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-white">{pairLabel}</span>
                    <span className="text-[10px] text-zinc-500 truncate">{market.name}</span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 text-[10px] text-zinc-500">
                    <span>{CATEGORY_LABELS[market.category]}</span>
                    <span>·</span>
                    <span className="font-mono text-zinc-400">{activeBrokers.join(" / ")}</span>
                    {!connected && pausedReason && (
                      <>
                        <span>·</span>
                        <span className="text-amber-400/80 truncate">{pausedReason}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {connected ? (
                  <Link
                    href={`/mercado?symbol=${encodeURIComponent(market.symbol)}`}
                    title={feedLabel}
                    className="rounded-lg border border-white/10 px-2.5 py-1 text-[10px] font-semibold text-zinc-300 transition hover:border-gold/50 hover:text-gold"
                  >
                    Abrir
                  </Link>
                ) : market.category !== "crypto" ? (
                  <button
                    type="button"
                    onClick={() => onConnectBroker("mt5")}
                    className="rounded-lg border border-white/10 px-2 py-1 text-[10px] font-semibold text-zinc-400 transition hover:border-white/25 hover:text-white"
                  >
                    Conectar
                  </button>
                ) : (
                  <span className="text-[10px] text-zinc-600">Pausado</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
