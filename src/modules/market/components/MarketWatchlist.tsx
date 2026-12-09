"use client";

import type { PairMarketStatus } from "@/lib/binance";
import { formatMarketPair } from "@/lib/markets";
import { ModuleGlyph } from "@/components/ModuleGlyph";
import { openCommandPalette } from "@/components/CommandPalette";
import { formatUsd, priceDigits } from "@/modules/trading/types";
import {
  WATCH_GROUPS,
  pairHealth,
  type LivePrice,
  type MarketCategory,
  type MarketDisplayItem,
} from "../types";

interface MarketWatchlistProps {
  marketCategory: MarketCategory;
  onCategoryChange: (cat: MarketCategory) => void;
  searchOpen: boolean;
  onToggleSearch: () => void;
  search: string;
  onSearchChange: (value: string) => void;
  sortBy: "watch" | "gainers" | "losers";
  onSortChange: (sort: "watch" | "gainers" | "losers") => void;
  filteredPairs: MarketDisplayItem[];
  collapsedGroups: Record<string, boolean>;
  onToggleGroup: (groupId: string) => void;
  prices: Map<string, LivePrice>;
  pairStatus: Map<string, PairMarketStatus>;
  selectedSymbol: string;
  isAdmin: boolean;
  onSelectPair: (symbol: string) => void;
}

export default function MarketWatchlist({
  marketCategory,
  onCategoryChange,
  searchOpen,
  onToggleSearch,
  search,
  onSearchChange,
  sortBy,
  onSortChange,
  filteredPairs,
  collapsedGroups,
  onToggleGroup,
  prices,
  pairStatus,
  selectedSymbol,
  isAdmin,
  onSelectPair,
}: MarketWatchlistProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="px-2 pt-2 pb-1.5">
        <button
          type="button"
          aria-label="Buscar mercado o acción (Cmd+K)"
          onClick={openCommandPalette}
          className="flex w-full items-center justify-between gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-white/55 transition hover:border-gold/35 hover:bg-white/10 hover:text-white"
        >
          <span className="flex min-w-0 items-center gap-2">
            <ModuleGlyph id="search" className="h-3.5 w-3.5 shrink-0 text-gold" />
            <span className="truncate text-[11px]">Buscar mercado o acción...</span>
          </span>
          <kbd className="shrink-0 rounded border border-white/15 bg-white/10 px-1.5 py-0.5 text-[9px] font-semibold text-white/60">
            ⌘K
          </kbd>
        </button>
      </div>

      <div className="flex items-center gap-1 overflow-x-auto px-2 pt-1 pb-1.5 text-[11px] border-b border-white/5 scrollbar-none">
        {(
          [
            { id: "all", label: "Todos" },
            { id: "crypto", label: "Cripto" },
            { id: "forex", label: "Forex" },
            { id: "commodities", label: "Metales" },
            { id: "indices", label: "Índices" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => onCategoryChange(tab.id)}
            className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors shrink-0 ${
              marketCategory === tab.id
                ? "bg-gold/20 text-gold border border-gold/30"
                : "text-white/40 hover:text-white"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-1 px-2 py-2">
        <span className="flex-1" />
        <button
          type="button"
          onClick={onToggleSearch}
          aria-label="Buscar símbolo"
          className={`flex h-7 w-7 items-center justify-center rounded-lg transition ${
            searchOpen ? "text-gold bg-gold/10" : "text-white/40 hover:text-white"
          }`}
        >
          <ModuleGlyph id="search" className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onSortChange(sortBy === "gainers" ? "watch" : "gainers")}
          className={`h-7 w-7 text-[11px] font-bold ${sortBy === "gainers" ? "text-gold" : "text-white/40"}`}
        >
          ↑
        </button>
        <button
          type="button"
          onClick={() => onSortChange(sortBy === "losers" ? "watch" : "losers")}
          className={`h-7 w-7 text-[11px] font-bold ${sortBy === "losers" ? "text-zinc-400" : "text-white/40"}`}
        >
          ↓
        </button>
      </div>

      {searchOpen && (
        <div className="px-2 pb-2">
          <input
            autoFocus
            type="search"
            autoComplete="off"
            placeholder="BTC, EURUSD, XAU…"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full border-b border-white/15 bg-transparent py-1.5 text-xs text-white outline-none focus:border-gold"
          />
        </div>
      )}

      <div className="grid grid-cols-[minmax(0,1.4fr)_1fr_0.9fr] gap-1 border-b border-white/10 px-2 py-1.5 text-[10px] uppercase tracking-wide text-white/30">
        <span>Símbolo</span>
        <span className="text-right">Precio</span>
        <span className="text-right">24h</span>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-none">
        {sortBy === "watch" && !search
          ? WATCH_GROUPS.filter((g) => marketCategory === "all" || g.category === marketCategory).map(
              (group) => {
                const rows = filteredPairs.filter(group.match);
                if (!rows.length) return null;
                const collapsed = Boolean(collapsedGroups[group.id]);
                return (
                  <div key={group.id}>
                    <button
                      type="button"
                      onClick={() => onToggleGroup(group.id)}
                      className="flex w-full items-center gap-1 px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500 hover:text-zinc-300"
                    >
                      {group.label}
                    </button>
                    {!collapsed &&
                      rows.map((p) => (
                        <WatchRow
                          key={p.symbol}
                          pair={p}
                          live={prices.get(p.symbol)}
                          selected={selectedSymbol === p.symbol}
                          working={pairHealth(p, prices, pairStatus).working}
                          admin={isAdmin}
                          onSelect={() => onSelectPair(p.symbol)}
                        />
                      ))}
                  </div>
                );
              }
            )
          : filteredPairs.map((p) => (
              <WatchRow
                key={p.symbol}
                pair={p}
                live={prices.get(p.symbol)}
                selected={selectedSymbol === p.symbol}
                working={pairHealth(p, prices, pairStatus).working}
                admin={isAdmin}
                onSelect={() => onSelectPair(p.symbol)}
              />
            ))}
      </div>
    </div>
  );
}

function WatchRow({
  pair,
  live,
  selected,
  working,
  admin,
  onSelect,
}: {
  pair: MarketDisplayItem;
  live?: LivePrice;
  selected: boolean;
  working: boolean;
  admin: boolean;
  onSelect: () => void;
}) {
  const price = live?.price;
  const pct = live?.change;
  const up = (pct || 0) >= 0;
  const tone = !working ? "text-zinc-600" : up ? "text-gold" : "text-zinc-500";
  const digits = priceDigits(price || 0);

  return (
    <button
      type="button"
      disabled={admin ? false : !working}
      onClick={onSelect}
      className={`grid w-full grid-cols-[minmax(0,1.4fr)_1fr_0.9fr] items-center gap-1 border-l-2 px-2 py-[6px] text-left text-[12px] ${
        selected ? "border-gold bg-gold/[0.07]" : "border-transparent hover:bg-white/[0.03]"
      } ${!working ? "opacity-40" : ""}`}
    >
      <span className="flex min-w-0 items-center gap-1.5">
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${working ? "bg-gold" : "bg-zinc-600"}`} />
        <span className="truncate font-medium text-white">{formatMarketPair(pair.symbol)}</span>
        {pair.category !== "crypto" && (
          <span className="text-[9px] text-gold/80 px-1 rounded bg-gold/10 uppercase tracking-tighter">
            {pair.category === "forex" ? "FX" : pair.category === "commodities" ? "CMD" : "IDX"}
          </span>
        )}
      </span>
      <span className={`text-right font-mono ${working ? "text-white" : "text-zinc-600"}`}>
        {working && price ? formatUsd(price, digits) : pair.category !== "crypto" ? "MT5" : "—"}
      </span>
      <span className={`text-right font-mono ${tone}`}>
        {working && pct != null
          ? `${up ? "+" : ""}${pct.toFixed(2)}%`
          : pair.category !== "crypto"
            ? "Direct"
            : "—"}
      </span>
    </button>
  );
}
