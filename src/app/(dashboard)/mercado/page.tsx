"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import LiveChart, { CHART_INTERVALS } from "@/components/LiveChart";
import { getUser } from "@/lib/auth";
import { hasCapability } from "@/lib/plans";
import { isStaff } from "@/lib/roles";
import {
  FOREX_MARKETS,
  COMMODITY_MARKETS,
  INDEX_MARKETS,
  formatMarketPair,
} from "@/lib/markets";
import {
  DEFAULT_SCRIPTS,
  indicatorCategoryLabel,
  loadIndicatorScripts,
  newIndicatorScript,
  normalizeIndicatorCategory,
  type IndicatorScript,
} from "@/lib/indicatorScript";
import { hydrateIndicatorScripts, persistIndicatorScripts } from "@/lib/indicatorSync";
import {
  getSymbolIndicatorIds,
  hasSavedChartIndicatorMap,
  loadChartIndicatorMap,
  saveChartIndicatorMap,
  setSymbolIndicatorEnabled,
  setSymbolIndicatorIds,
  type ChartIndicatorMap,
} from "@/lib/chartIndicatorMap";
import { loadChartPrefs, saveChartPrefs } from "@/lib/chartPrefs";
import ModuleGate from "@/components/ModuleGate";
import { ModuleGlyph } from "@/components/ModuleGlyph";
import { api } from "@/lib/api";
import { toast } from "@/lib/toast";
import { getEffectiveDeskMode, subscribeUiPrefs, type DeskMode } from "@/lib/uiPrefs";
import { formatCompact, formatUsd, priceDigits } from "@/modules/trading/types";
import { useTradingDesk } from "@/modules/trading/hooks/useTradingDesk";
import {
  ALL_DISPLAY_PAIRS,
  pairHealth,
  type MarketCategory,
} from "@/modules/market/types";
import { useMarketStream } from "@/modules/market/hooks/useMarketStream";
import MarketWatchlist from "@/modules/market/components/MarketWatchlist";
import MarketBottomPanel from "@/modules/market/components/MarketBottomPanel";
import IndicatorSourceDrawer from "@/modules/market/components/IndicatorSourceDrawer";
import MarketOrderDrawer, {
  INDICATOR_DRAG_MIME,
  type DragIndicatorPayload,
} from "@/modules/market/components/MarketOrderDrawer";

const DOCK_STORAGE_KEY = "orion_mercado_dock_v1";

function loadDockOpen(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = localStorage.getItem(DOCK_STORAGE_KEY);
    if (raw === "1") return true;
    if (raw === "0") return false;
  } catch {
    /* ignore */
  }
  return window.innerWidth >= 1024;
}

function saveDockOpen(open: boolean) {
  try {
    localStorage.setItem(DOCK_STORAGE_KEY, open ? "1" : "0");
  } catch {
    /* ignore */
  }
}

const LEFT_DOCK_WIDTH_KEY = "orion_mercado_left_width_v1";
const DEFAULT_LEFT_WIDTH = 288;
const MIN_LEFT_WIDTH = 165;
const MAX_LEFT_WIDTH = 380;

function loadLeftDockWidth(): number {
  if (typeof window === "undefined") return DEFAULT_LEFT_WIDTH;
  try {
    const n = Number(localStorage.getItem(LEFT_DOCK_WIDTH_KEY));
    if (Number.isFinite(n) && n >= MIN_LEFT_WIDTH && n <= MAX_LEFT_WIDTH) {
      return Math.round(n);
    }
  } catch {
    /* ignore */
  }
  return DEFAULT_LEFT_WIDTH;
}

function saveLeftDockWidth(width: number) {
  try {
    localStorage.setItem(LEFT_DOCK_WIDTH_KEY, String(Math.round(width)));
  } catch {
    /* ignore */
  }
}

const RIGHT_DOCK_STORAGE_KEY = "orion_mercado_right_dock_v1";

function loadRightDockOpen(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = localStorage.getItem(RIGHT_DOCK_STORAGE_KEY);
    if (raw === "1") return true;
    if (raw === "0") return false;
  } catch {
    /* ignore */
  }
  return window.innerWidth >= 1200;
}

function saveRightDockOpen(open: boolean) {
  try {
    localStorage.setItem(RIGHT_DOCK_STORAGE_KEY, open ? "1" : "0");
  } catch {
    /* ignore */
  }
}

export default function MercadoPage() {
  const user = getUser();
  const isAdmin = isStaff(user);
  const canTrade = hasCapability(user, "manual_orders") || isAdmin;
  const canIndicators =
    isAdmin || hasCapability(user, "indicators_library") || hasCapability(user, "indicators_editor");
  const [selectedSymbol, setSelectedSymbol] = useState("BTCUSDT");
  const { prices, pairStatus, streamConnected, streamError } = useMarketStream();
  const { accounts, brokers, positions, trades, loadPositions, loadTrades } = useTradingDesk(8000);
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<"watch" | "gainers" | "losers">("watch");
  const [scripts, setScripts] = useState<IndicatorScript[]>([]);
  const [chartIndicatorsMap, setChartIndicatorsMap] = useState<ChartIndicatorMap>({});
  const [scriptErrors, setScriptErrors] = useState<Record<string, string>>({});
  const [inspectedIndicator, setInspectedIndicator] = useState<DragIndicatorPayload | null>(null);
  const [dockTab, setDockTab] = useState<"watch" | "trade">("watch");
  const [marketCategory, setMarketCategory] = useState<MarketCategory>("all");
  const [dockOpen, setDockOpenState] = useState(false);
  const [leftDockWidth, setLeftDockWidth] = useState(DEFAULT_LEFT_WIDTH);
  const [resizingLeft, setResizingLeft] = useState(false);
  const leftResizeRef = useRef<{ startX: number; startWidth: number } | null>(null);
  const [rightDockOpen, setRightDockOpenState] = useState(false);
  const [rightTab, setRightTab] = useState<"order" | "indicators">("order");
  const [isDraggingIndicator, setIsDraggingIndicator] = useState(false);
  const [selectedBroker, setSelectedBroker] = useState("binance");
  const [deskMode, setDeskModeState] = useState<DeskMode>(() => getEffectiveDeskMode(isAdmin));

  useEffect(() => {
    setDeskModeState(getEffectiveDeskMode(isAdmin));
    return subscribeUiPrefs(() => setDeskModeState(getEffectiveDeskMode(isAdmin)));
  }, [isAdmin]);

  function setDockOpen(open: boolean) {
    setDockOpenState(open);
    saveDockOpen(open);
  }

  function setRightDockOpen(open: boolean) {
    setRightDockOpenState(open);
    saveRightDockOpen(open);
  }

  useEffect(() => {
    setDockOpenState(loadDockOpen());
    setLeftDockWidth(loadLeftDockWidth());
    setRightDockOpenState(loadRightDockOpen());
  }, []);

  useEffect(() => {
    if (!resizingLeft) return;
    function onPointerMove(e: PointerEvent) {
      const info = leftResizeRef.current;
      if (!info) return;
      const next = Math.min(
        MAX_LEFT_WIDTH,
        Math.max(MIN_LEFT_WIDTH, Math.round(info.startWidth + (e.clientX - info.startX)))
      );
      setLeftDockWidth(next);
    }
    function onPointerUp() {
      setResizingLeft(false);
      leftResizeRef.current = null;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    }
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    return () => {
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, [resizingLeft]);

  useEffect(() => {
    if (!resizingLeft) saveLeftDockWidth(leftDockWidth);
  }, [leftDockWidth, resizingLeft]);

  const [ticketSide, setTicketSide] = useState<"buy" | "sell">("buy");
  const [orderType, setOrderType] = useState<"market" | "limit">("market");
  const [limitPrice, setLimitPrice] = useState("");
  const [qty, setQty] = useState("0.01");
  const [sl, setSl] = useState("");
  const [tp, setTp] = useState("");
  const [selectedAccountId, setSelectedAccountId] = useState<number | "">("");
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [bottomTab, setBottomTab] = useState<"positions" | "orders" | "history">("positions");
  const [closingTicket, setClosingTicket] = useState<string | number | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [interval, setChartTf] = useState(() => loadChartPrefs().interval);
  const [chartReady, setChartReady] = useState(false);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("q");
    if (q) {
      setSearch(q);
      setSearchOpen(true);
    }
  }, []);

  useEffect(() => {
    const prefs = loadChartPrefs();
    const symbolParam = new URLSearchParams(window.location.search).get("symbol")?.trim().toUpperCase();
    const initialSymbol =
      symbolParam && ALL_DISPLAY_PAIRS.some((p) => p.symbol === symbolParam)
        ? symbolParam
        : prefs.symbol;
    setSelectedSymbol(initialSymbol);
    if (symbolParam && initialSymbol === symbolParam) {
      saveChartPrefs({ symbol: initialSymbol });
    }
    const loadedScripts = loadIndicatorScripts();
    setScripts(loadedScripts);
    const hadMap = hasSavedChartIndicatorMap();
    const loadedMap = loadChartIndicatorMap();
    if (!hadMap) {
      const legacyEnabled = loadedScripts.filter((s) => s.enabled && !s.blocked).map((s) => s.id);
      const seeded = legacyEnabled.length
        ? setSymbolIndicatorIds({}, initialSymbol, legacyEnabled)
        : {};
      setChartIndicatorsMap(seeded);
      saveChartIndicatorMap(seeded);
    } else {
      setChartIndicatorsMap(loadedMap);
    }
    setChartReady(true);
    void hydrateIndicatorScripts().then((list) => {
      setScripts(list);
      if (!hasSavedChartIndicatorMap()) {
        const legacyEnabled = list.filter((s) => s.enabled && !s.blocked).map((s) => s.id);
        const seeded = legacyEnabled.length
          ? setSymbolIndicatorIds({}, initialSymbol, legacyEnabled)
          : {};
        setChartIndicatorsMap(seeded);
        saveChartIndicatorMap(seeded);
      }
    });
  }, []);

  const persistScripts = (next: IndicatorScript[]) => {
    setScripts(next);
    persistIndicatorScripts(next);
  };

  const activeIdsForSymbol = useMemo(
    () => new Set(getSymbolIndicatorIds(chartIndicatorsMap, selectedSymbol)),
    [chartIndicatorsMap, selectedSymbol]
  );

  const chartScripts = useMemo(
    () =>
      scripts.map((s) => ({
        ...s,
        enabled: !s.blocked && activeIdsForSymbol.has(s.id),
      })),
    [scripts, activeIdsForSymbol]
  );

  function updateChartIndicatorMap(nextMap: ChartIndicatorMap) {
    setChartIndicatorsMap(nextMap);
    saveChartIndicatorMap(nextMap);
  }

  function handleChartScriptsChange(nextChartScripts: IndicatorScript[]) {
    const enabledIds = nextChartScripts
      .filter((s) => s.enabled && !s.blocked)
      .map((s) => s.id);
    updateChartIndicatorMap(setSymbolIndicatorIds(chartIndicatorsMap, selectedSymbol, enabledIds));
  }

  function toggleIndicator(scriptId: string, forceEnable?: boolean) {
    const target = scripts.find((s) => s.id === scriptId);
    if (!target || target.blocked) return;
    const currentlyEnabled = activeIdsForSymbol.has(scriptId);
    const nextEnabled = forceEnable !== undefined ? forceEnable : !currentlyEnabled;
    updateChartIndicatorMap(
      setSymbolIndicatorEnabled(chartIndicatorsMap, selectedSymbol, scriptId, nextEnabled)
    );
    toast.info(
      nextEnabled
        ? `“${target.name}” aplicado en ${formatMarketPair(selectedSymbol)}`
        : `“${target.name}” quitado de ${formatMarketPair(selectedSymbol)}`
    );
  }

  const inspectedDetails = useMemo(() => {
    if (!inspectedIndicator) return null;
    if (inspectedIndicator.kind === "script") {
      const s = scripts.find((item) => item.id === inspectedIndicator.id);
      if (!s) return null;
      return {
        kind: "script" as const,
        id: s.id,
        name: s.name,
        source: s.source,
        categoryLabel: indicatorCategoryLabel(
          normalizeIndicatorCategory(s.category, s.name, s.source),
          s.name,
          s.source
        ),
        activeOnChart: !s.blocked && activeIdsForSymbol.has(s.id),
        blocked: Boolean(s.blocked),
        error: scriptErrors[s.id],
      };
    }
    const tpl = DEFAULT_SCRIPTS.find((t) => t.id === inspectedIndicator.id);
    if (!tpl) return null;
    const existing = scripts.find(
      (s) => s.id === tpl.id || s.name.trim().toLowerCase() === tpl.name.trim().toLowerCase()
    );
    if (existing) {
      return {
        kind: "script" as const,
        id: existing.id,
        name: existing.name,
        source: existing.source,
        categoryLabel: indicatorCategoryLabel(
          normalizeIndicatorCategory(existing.category, existing.name, existing.source),
          existing.name,
          existing.source
        ),
        activeOnChart: !existing.blocked && activeIdsForSymbol.has(existing.id),
        blocked: Boolean(existing.blocked),
        error: scriptErrors[existing.id],
      };
    }
    return {
      kind: "template" as const,
      id: tpl.id,
      name: tpl.name,
      source: tpl.source,
      categoryLabel: indicatorCategoryLabel(tpl.category, tpl.name, tpl.source),
      activeOnChart: false,
      blocked: false,
      error: undefined,
    };
  }, [inspectedIndicator, scripts, activeIdsForSymbol, scriptErrors]);

  function handleSaveInspectedSource(nextSource: string) {
    if (!inspectedDetails) return;
    if (inspectedDetails.kind === "script") {
      persistScripts(
        scripts.map((s) => (s.id === inspectedDetails.id ? { ...s, source: nextSource } : s))
      );
      toast.success(`Código de “${inspectedDetails.name}” actualizado`);
      return;
    }
    const tpl = DEFAULT_SCRIPTS.find((t) => t.id === inspectedDetails.id);
    if (!tpl) return;
    const created = newIndicatorScript({
      name: tpl.name,
      source: nextSource,
      category: tpl.category,
      enabled: false,
    });
    persistScripts([...scripts, created]);
    setInspectedIndicator({ kind: "script", id: created.id });
    toast.success(`“${tpl.name}” guardado en tus scripts`);
  }

  function addTemplateIndicator(templateId: string) {
    const tpl = DEFAULT_SCRIPTS.find((t) => t.id === templateId);
    if (!tpl) return;
    const existing = scripts.find(
      (s) => s.id === tpl.id || s.name.trim().toLowerCase() === tpl.name.trim().toLowerCase()
    );
    if (existing) {
      toggleIndicator(existing.id, true);
      return;
    }
    const created = newIndicatorScript({
      name: tpl.name,
      source: tpl.source,
      category: tpl.category,
      enabled: false,
    });
    persistScripts([...scripts, created]);
    updateChartIndicatorMap(
      setSymbolIndicatorEnabled(chartIndicatorsMap, selectedSymbol, created.id, true)
    );
    toast.success(`“${tpl.name}” aplicado en ${formatMarketPair(selectedSymbol)}`);
  }

  function handleChartDragOver(e: React.DragEvent<HTMLDivElement>) {
    if (!e.dataTransfer.types.includes(INDICATOR_DRAG_MIME)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    if (!isDraggingIndicator) setIsDraggingIndicator(true);
  }

  function handleChartDragLeave(e: React.DragEvent<HTMLDivElement>) {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setIsDraggingIndicator(false);
  }

  function handleChartDrop(e: React.DragEvent<HTMLDivElement>) {
    setIsDraggingIndicator(false);
    const raw = e.dataTransfer.getData(INDICATOR_DRAG_MIME);
    if (!raw) return;
    e.preventDefault();
    try {
      const payload = JSON.parse(raw) as DragIndicatorPayload;
      if (payload.kind === "script") {
        toggleIndicator(payload.id, true);
      } else if (payload.kind === "template") {
        addTemplateIndicator(payload.id);
      }
    } catch {
      /* ignore malformed drop payload */
    }
  }

  const isMt5Pair = useMemo(
    () =>
      FOREX_MARKETS.some((m) => m.symbol === selectedSymbol) ||
      COMMODITY_MARKETS.some((m) => m.symbol === selectedSymbol) ||
      INDEX_MARKETS.some((m) => m.symbol === selectedSymbol),
    [selectedSymbol]
  );

  useEffect(() => {
    if (isMt5Pair) {
      setSelectedBroker("mt5");
    } else {
      setSelectedBroker((prev) => (prev === "mt5" ? "binance" : prev));
    }
  }, [isMt5Pair, selectedSymbol]);

  const brokerAccounts = useMemo(
    () => accounts.filter((a) => a.brokerId === selectedBroker),
    [accounts, selectedBroker]
  );

  useEffect(() => {
    const primary =
      brokerAccounts.find((a) => a.isPrimary && a.status === "connected") ||
      brokerAccounts.find((a) => a.status === "connected") ||
      brokerAccounts[0];
    setSelectedAccountId(primary ? primary.id : "");
  }, [selectedBroker, brokerAccounts]);

  const selectedAccount = accounts.find((a) => a.id === selectedAccountId);
  const canOperateAccount = Boolean(selectedAccount && selectedAccount.status === "connected");
  const isAccountConnected = canOperateAccount;
  const accountMode = "REAL";
  const openPnl = positions.reduce((sum, p) => sum + p.profit, 0);

  async function handleSubmitOrder() {
    if (!user) return;
    const qtyNum = parseFloat(qty);
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      toast.error(isMt5Pair ? "Indica el lote (ej: 0.10)" : "Indica una cantidad válida");
      return;
    }
    if (!canOperateAccount) {
      toast.error("Para operar en modo REAL, conecta y verifica tu cuenta en Cuentas Broker.");
      return;
    }
    setIsSubmittingOrder(true);
    try {
      const payload = {
        broker: selectedBroker,
        symbol: selectedSymbol,
        side: ticketSide,
        comment: "Orion Mercado",
        ...(selectedAccountId ? { brokerAccountId: selectedAccountId as number } : {}),
        ...(sl ? { sl: Number(sl) } : {}),
        ...(tp ? { tp: Number(tp) } : {}),
        ...(isMt5Pair ? { lot: qtyNum } : { quantity: qtyNum }),
      };
      const res = await api.engine.order(payload);
      if (res.success) {
        const data = (res.data || {}) as { ticket?: string | number };
        toast.success(
          `Orden ${ticketSide === "buy" ? "Compra" : "Venta"} enviada${
            data.ticket ? ` · #${data.ticket}` : ""
          }`
        );
        void loadPositions();
        void loadTrades();
        setBottomTab("positions");
      } else {
        toast.error((res as { error?: string }).error || "Error al enviar la orden");
      }
    } finally {
      setIsSubmittingOrder(false);
    }
  }

  async function handleClosePosition(broker: string, ticket: string | number) {
    setClosingTicket(ticket);
    try {
      const res = await api.engine.closePosition(broker, ticket);
      if (res.success) {
        toast.success("Posición cerrada");
        void loadPositions();
        void loadTrades();
      } else {
        toast.error((res as { error?: string }).error || "Error al cerrar posición");
      }
    } finally {
      setClosingTicket(null);
    }
  }

  const filteredPairs = useMemo(() => {
    const q = search.toLowerCase();
    let list = ALL_DISPLAY_PAIRS.filter(
      (p) =>
        (marketCategory === "all" || p.category === marketCategory) &&
        (p.symbol.toLowerCase().includes(q) ||
         p.base.toLowerCase().includes(q) ||
         p.name.toLowerCase().includes(q))
    );

    if (!isAdmin) {
      list = list.filter((p) => pairHealth(p, prices, pairStatus).working);
    }

    if (sortBy === "gainers") {
      list = [...list].sort(
        (a, b) => (prices.get(b.symbol)?.change ?? -Infinity) - (prices.get(a.symbol)?.change ?? -Infinity)
      );
    } else if (sortBy === "losers") {
      list = [...list].sort(
        (a, b) => (prices.get(a.symbol)?.change ?? Infinity) - (prices.get(b.symbol)?.change ?? Infinity)
      );
    } else {
      list = [...list].sort(
        (a, b) =>
          Number(pairHealth(b, prices, pairStatus).working) -
          Number(pairHealth(a, prices, pairStatus).working)
      );
    }
    return list;
  }, [search, sortBy, prices, pairStatus, isAdmin, marketCategory]);

  const selectedPrice = prices.get(selectedSymbol);
  const selectedUp = (selectedPrice?.change || 0) >= 0;
  const digits = priceDigits(selectedPrice?.price || 0);
  const livePrice = selectedPrice?.price || 0;

  function toggleDock(tab?: "watch" | "trade") {
    if (tab) {
      if (dockOpen && dockTab === tab) {
        setDockOpen(false);
        return;
      }
      setDockTab(tab);
      setDockOpen(true);
      return;
    }
    setDockOpen(!dockOpen);
  }

  function selectPair(symbol: string) {
    if (!isAdmin && !pairHealth(symbol, prices, pairStatus).working) return;
    setSelectedSymbol(symbol);
    saveChartPrefs({ symbol });
    if (typeof window !== "undefined" && window.innerWidth < 1024) setDockOpen(false);
  }

  const watchlistBody = (
    <MarketWatchlist
      marketCategory={marketCategory}
      onCategoryChange={setMarketCategory}
      searchOpen={searchOpen}
      onToggleSearch={() => setSearchOpen((v) => !v)}
      search={search}
      onSearchChange={setSearch}
      sortBy={sortBy}
      onSortChange={setSortBy}
      filteredPairs={filteredPairs}
      collapsedGroups={collapsedGroups}
      onToggleGroup={(id) =>
        setCollapsedGroups((prev) => ({ ...prev, [id]: !prev[id] }))
      }
      prices={prices}
      pairStatus={pairStatus}
      selectedSymbol={selectedSymbol}
      isAdmin={isAdmin}
      onSelectPair={selectPair}
    />
  );

  const rightDockContent = (
    <MarketOrderDrawer
      rightTab={rightTab}
      onTabChange={setRightTab}
      onCloseDrawer={() => setRightDockOpen(false)}
      selectedBroker={selectedBroker}
      onBrokerChange={setSelectedBroker}
      brokers={brokers}
      isAccountConnected={isAccountConnected}
      brokerAccounts={brokerAccounts}
      selectedAccountId={selectedAccountId}
      onAccountChange={setSelectedAccountId}
      ticketSide={ticketSide}
      onSideChange={setTicketSide}
      selectedSymbol={selectedSymbol}
      isMt5Pair={isMt5Pair}
      qty={qty}
      onQtyChange={setQty}
      sl={sl}
      onSlChange={setSl}
      tp={tp}
      onTpChange={setTp}
      livePrice={livePrice}
      digits={digits}
      canOperateAccount={canOperateAccount}
      isSubmittingOrder={isSubmittingOrder}
      onSubmitOrder={() => void handleSubmitOrder()}
      scripts={chartScripts}
      inspectedIndicator={inspectedIndicator}
      onInspectIndicator={(payload) => setInspectedIndicator(payload)}
    />
  );

  return (
    <ModuleGate moduleId="market">
    <div className="relative flex h-full w-full min-w-0 overflow-hidden bg-[#0a0a0a] text-white">
      {/* Left Watchlist Sidebar (Desktop — full height, manually resizable) */}
      <aside
        style={{ width: dockOpen ? `${leftDockWidth}px` : "0px" }}
        className={`relative hidden shrink-0 flex-col overflow-hidden border-r border-white/10 bg-[#0a0a0a] lg:flex ${
          resizingLeft ? "" : "transition-[width] duration-200"
        } ${dockOpen ? "" : "border-r-0"}`}
      >
        {dockOpen && (
          <>
            <div className="flex h-10 shrink-0 items-center justify-between border-b border-white/10 px-3">
              <span className="text-[12px] uppercase font-bold tracking-wider text-gold">Mercados</span>
              <button
                type="button"
                onClick={() => setDockOpen(false)}
                className="text-[12px] text-white/30 hover:text-white"
                aria-label="Ocultar panel"
              >
                Ocultar
              </button>
            </div>
            {watchlistBody}
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Ajustar ancho de barra de mercados"
              title="Arrastra para ajustar ancho · Doble clic para restablecer"
              onPointerDown={(e) => {
                e.preventDefault();
                leftResizeRef.current = { startX: e.clientX, startWidth: leftDockWidth };
                setResizingLeft(true);
              }}
              onDoubleClick={() => {
                setLeftDockWidth(DEFAULT_LEFT_WIDTH);
                saveLeftDockWidth(DEFAULT_LEFT_WIDTH);
              }}
              className={`absolute inset-y-0 right-0 z-30 w-1.5 cursor-col-resize transition-colors ${
                resizingLeft ? "bg-gold/70" : "hover:bg-gold/45"
              }`}
            />
          </>
        )}
      </aside>

      {/* Main Content Area: Top Bar + Chart / Right Panel */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex h-10 shrink-0 items-center gap-3 border-b border-white/10 px-4">
          {!dockOpen && (
            <button
              type="button"
              onClick={() => toggleDock()}
              className="hidden h-7 items-center gap-1 text-xs font-semibold text-white/50 hover:text-gold lg:inline-flex"
              aria-label="Mostrar mercados"
              title="Mostrar mercados"
            >
              <span>›</span>
              <span className="text-[11px] uppercase tracking-wider">Mercados</span>
            </button>
          )}
          <div className="ml-2 flex items-center gap-2.5 lg:ml-6">
            <span className="font-mono text-sm font-bold text-white">{formatMarketPair(selectedSymbol)}</span>
            <span className={`font-mono text-lg font-black ${selectedUp ? "text-gold" : "text-zinc-500"}`}>
              {selectedPrice ? formatUsd(selectedPrice.price, digits) : "—"}
            </span>
            <span className={`font-mono text-xs font-bold ${selectedUp ? "text-gold" : "text-zinc-500"}`}>
              {selectedPrice ? `${selectedUp ? "+" : ""}${selectedPrice.change.toFixed(2)}%` : ""}
            </span>
          </div>
          <div className="ml-2 hidden items-center gap-0.5 md:flex">
            {CHART_INTERVALS.map((tf) => (
              <button
                key={tf.value}
                type="button"
                onClick={() => {
                  setChartTf(tf.value);
                  saveChartPrefs({ interval: tf.value });
                }}
                className={`px-2 py-1 text-[10px] font-bold ${
                  interval === tf.value ? "text-gold" : "text-zinc-500 hover:text-white"
                }`}
              >
                {tf.label}
              </button>
            ))}
            <span className="mx-1.5 h-3.5 w-px bg-white/10" />
            <button
              type="button"
              onClick={() => {
                setRightTab("indicators");
                setRightDockOpen(true);
              }}
              className={`flex items-center gap-1.5 px-2 py-1 text-[11px] font-semibold transition ${
                rightDockOpen && rightTab === "indicators"
                  ? "text-gold"
                  : "text-zinc-400 hover:text-white"
              }`}
              title="Abrir panel de indicadores"
            >
              <ModuleGlyph id="indicators" className="h-3.5 w-3.5" />
              <span>Indicadores</span>
            </button>
          </div>
          <div className="ml-auto hidden gap-3 text-[10px] text-zinc-500 lg:flex items-center">
            <span>H <span className="font-mono text-zinc-200">{selectedPrice?.high ? formatUsd(selectedPrice.high, digits) : "—"}</span></span>
            <span>L <span className="font-mono text-zinc-200">{selectedPrice?.low ? formatUsd(selectedPrice.low, digits) : "—"}</span></span>
            <span>Vol <span className="font-mono text-gold">{formatCompact(selectedPrice?.quoteVolume || 0)}</span></span>

            {/* Right panel toggle button (only shown in topbar when right sidebar is collapsed) */}
            {!rightDockOpen && (
              <button
                type="button"
                onClick={() => setRightDockOpen(true)}
                className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs font-bold text-zinc-300 transition hover:border-gold/40 hover:text-gold"
                title="Abrir panel operativo"
              >
                <span>Operar</span>
                {positions.length > 0 && (
                  <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-500 px-1 text-[9px] font-bold text-black">
                    {positions.length}
                  </span>
                )}
                <span className="text-[10px]">‹</span>
              </button>
            )}
          </div>
          <div className="ml-auto flex gap-2 lg:hidden items-center">
            <button
              type="button"
              onClick={() => toggleDock("watch")}
              className={`text-[11px] uppercase ${dockOpen && dockTab === "watch" ? "text-gold" : "text-white/45"}`}
            >
              Lista
            </button>
            <button
              type="button"
              onClick={() => setRightDockOpen(!rightDockOpen)}
              className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] uppercase font-bold transition border ${
                rightDockOpen
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-400"
                  : "border-zinc-800 bg-zinc-900 text-zinc-400"
              }`}
            >
              Operar
              {positions.length > 0 && (
                <span className="rounded-full bg-emerald-500 px-1 text-[8px] font-bold text-black">
                  {positions.length}
                </span>
              )}
            </button>
          </div>
        </div>

        <div className="relative flex min-h-0 flex-1">
          {/* Center: Chart + Bottom Positions */}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <div
              className="relative min-h-0 flex-1"
              onDragOver={handleChartDragOver}
              onDragLeave={handleChartDragLeave}
              onDrop={handleChartDrop}
            >
              {isDraggingIndicator && (
                <div className="pointer-events-none absolute inset-3 z-30 flex items-center justify-center rounded-2xl border-2 border-dashed border-gold/70 bg-black/55 backdrop-blur-[2px]">
                  <span className="rounded-full bg-gold/15 px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-gold">
                    Suelta aquí para aplicar el indicador en la gráfica
                  </span>
                </div>
              )}
              {chartReady ? (
                <LiveChart
                  symbol={selectedSymbol}
                  interval={interval}
                  fill
                  scripts={chartScripts}
                  onScriptsChange={handleChartScriptsChange}
                  onInspectScript={(id) => setInspectedIndicator({ kind: "script", id })}
                  adminTools={isAdmin}
                  onScriptResults={(results) => {
                    const next: Record<string, string> = {};
                    for (const result of results) {
                      if (result.error) next[result.id] = result.error;
                    }
                    setScriptErrors(next);
                  }}
                />
              ) : (
                <div className="flex h-full items-center justify-center text-sm text-zinc-500">Cargando gráfica...</div>
              )}
            </div>
            {inspectedDetails ? (
              <IndicatorSourceDrawer
                open
                name={inspectedDetails.name}
                categoryLabel={inspectedDetails.categoryLabel}
                source={inspectedDetails.source}
                symbol={selectedSymbol}
                activeOnChart={inspectedDetails.activeOnChart}
                blocked={inspectedDetails.blocked}
                error={inspectedDetails.error}
                canEdit={canIndicators}
                onSaveSource={handleSaveInspectedSource}
                onClose={() => setInspectedIndicator(null)}
              />
            ) : (
              <MarketBottomPanel
                bottomTab={bottomTab}
                onTabChange={setBottomTab}
                positions={positions}
                trades={trades}
                openPnl={openPnl}
                closingTicket={closingTicket}
                onClosePosition={(broker, ticket) => void handleClosePosition(broker, ticket)}
              />
            )}
          </div>
        </div>
      </div>

      {/* Right Dock: Operativas / Indicadores (Desktop — full height up to the top edge) */}
      <aside
        className={`hidden shrink-0 flex-col overflow-hidden border-l border-white/10 bg-[#08080a] transition-[width] duration-200 lg:flex ${
          rightDockOpen ? "w-[285px]" : "w-0 border-l-0"
        }`}
      >
        {rightDockOpen && rightDockContent}
      </aside>

      {/* Left Drawer (Mobile) */}
      {dockOpen && (
        <button
          type="button"
          aria-label="Cerrar panel"
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          onClick={() => setDockOpen(false)}
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[min(100%,20rem)] flex-col overflow-hidden border-r border-white/10 bg-[#0a0a0a] transition-transform duration-200 lg:hidden ${
          dockOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
          <span className="text-[12px] uppercase font-bold tracking-wider text-gold">Mercados</span>
          <button
            type="button"
            onClick={() => setDockOpen(false)}
            className="flex h-6 w-6 items-center justify-center rounded text-white/40 hover:text-white"
            aria-label="Cerrar panel de mercados"
          >
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        {watchlistBody}
      </aside>

      {/* Right Drawer (Mobile) */}
      {rightDockOpen && (
        <button
          type="button"
          aria-label="Cerrar panel operativo"
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          onClick={() => setRightDockOpen(false)}
        />
      )}
      <aside
        className={`fixed inset-y-0 right-0 z-40 flex w-[min(100%,19rem)] flex-col overflow-hidden border-l border-white/10 bg-[#0a0a0a] transition-transform duration-200 lg:hidden ${
          rightDockOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        {rightDockContent}
      </aside>
    </div>
    </ModuleGate>
  );
}
