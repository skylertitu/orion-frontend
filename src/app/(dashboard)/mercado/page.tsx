"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import LiveChart, { CHART_INTERVALS } from "@/components/LiveChart";
import { getUser } from "@/lib/auth";
import { hasCapability } from "@/lib/plans";
import { isStaff } from "@/lib/roles";
import { BINANCE_PAIRS, BINANCE_WS_URLS, fetchMarketStatus, fetchMarketTickers, type BinancePair, type BinanceNetwork, type PairMarketStatus } from "@/lib/binance";
import {
  FOREX_MARKETS,
  COMMODITY_MARKETS,
  INDEX_MARKETS,
  formatMarketPair,
} from "@/lib/markets";
import {
  loadIndicatorScripts,
  type IndicatorScript,
} from "@/lib/indicatorScript";
import { hydrateIndicatorScripts, persistIndicatorScripts } from "@/lib/indicatorSync";
import { loadChartPrefs, saveChartPrefs } from "@/lib/chartPrefs";
import ModuleGate from "@/components/ModuleGate";
import { ModuleGlyph } from "@/components/ModuleGlyph";
import { openCommandPalette } from "@/components/CommandPalette";
import { api, type BrokerAccountPublic, type BrokerStatus } from "@/lib/api";
import { toast } from "@/lib/toast";

interface EnginePosition {
  broker: string;
  ticket: string | number;
  symbol: string;
  side: string;
  quantity: number;
  lot?: number;
  openPrice: number;
  currentPrice: number;
  profit: number;
  sl?: number;
  tp?: number;
  openTime?: string;
  comment?: string;
  brokerAccountId?: number;
}

interface LivePrice {
  symbol: string;
  price: number;
  change: number;
  volume?: number;
  quoteVolume?: number;
  high?: number;
  low?: number;
}

const PRICE_FLUSH_MS = 400;
const REST_POLL_MS = 3000;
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

function formatUsd(value: number, digits = 2): string {
  if (!Number.isFinite(value) || value <= 0) return "—";
  return value.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function formatCompact(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "—";
  if (value >= 1e9) return `${(value / 1e9).toFixed(2)}B`;
  if (value >= 1e6) return `${(value / 1e6).toFixed(2)}M`;
  if (value >= 1e3) return `${(value / 1e3).toFixed(1)}K`;
  return value.toFixed(0);
}

interface MarketDisplayItem {
  symbol: string;
  base: string;
  name: string;
  category: "crypto" | "forex" | "commodities" | "indices";
  network?: BinanceNetwork;
}

const ALL_DISPLAY_PAIRS: MarketDisplayItem[] = [
  ...BINANCE_PAIRS.map((p) => ({ ...p, category: "crypto" as const })),
  ...FOREX_MARKETS.map((f) => ({
    symbol: f.symbol,
    base: f.base,
    name: f.name,
    category: "forex" as const,
  })),
  ...COMMODITY_MARKETS.map((c) => ({
    symbol: c.symbol,
    base: c.base,
    name: c.name,
    category: "commodities" as const,
  })),
  ...INDEX_MARKETS.map((i) => ({
    symbol: i.symbol,
    base: i.base,
    name: i.name,
    category: "indices" as const,
  })),
];

const WATCH_GROUPS: Array<{ id: string; label: string; category?: string; match: (p: MarketDisplayItem) => boolean }> = [
  { id: "majors", label: "PRINCIPALES CRIPTO", category: "crypto", match: (p) => p.category === "crypto" && ["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT"].includes(p.symbol) },
  { id: "solana", label: "SOLANA", category: "crypto", match: (p) => p.category === "crypto" && p.network === "solana" && p.symbol !== "SOLUSDT" },
  { id: "ethereum", label: "ETHEREUM", category: "crypto", match: (p) => p.category === "crypto" && p.network === "ethereum" && p.symbol !== "ETHUSDT" },
  { id: "otros", label: "OTROS CRIPTO", category: "crypto", match: (p) => p.category === "crypto" && !["bitcoin", "solana", "ethereum"].includes(p.network || "") && p.symbol !== "BNBUSDT" },
  { id: "forex", label: "FOREX (DIVISAS)", category: "forex", match: (p) => p.category === "forex" },
  { id: "commodities", label: "COMMODITIES (METALES)", category: "commodities", match: (p) => p.category === "commodities" },
  { id: "indices", label: "ÍNDICES", category: "indices", match: (p) => p.category === "indices" },
];

function priceDigits(price: number): number {
  if (price >= 1000) return 2;
  if (price >= 1) return 4;
  return 6;
}

function isPairLive(symbol: string, prices: Map<string, LivePrice>): boolean {
  const row = prices.get(symbol);
  return Boolean(row && Number.isFinite(row.price) && row.price > 0);
}

function pairHealth(
  target: MarketDisplayItem | string,
  prices: Map<string, LivePrice>,
  statusBySymbol: Map<string, PairMarketStatus>
): { working: boolean; reason: string } {
  const symbol = typeof target === "string" ? target : target.symbol;
  const isCrypto = typeof target === "string" 
    ? !FOREX_MARKETS.some(f => f.symbol === target) && !COMMODITY_MARKETS.some(c => c.symbol === target) && !INDEX_MARKETS.some(i => i.symbol === target)
    : target.category === "crypto";

  if (!isCrypto) {
    return { working: true, reason: "Operable en MT5" };
  }

  const live = isPairLive(symbol, prices);
  const status = statusBySymbol.get(symbol);
  if (status && !status.trading) {
    return { working: false, reason: status.reason || "Bloqueada en Binance" };
  }
  if (!live) {
    return { working: false, reason: "Sin señal de precio" };
  }
  return { working: true, reason: status?.reason || "Operable" };
}

export default function MercadoPage() {
  const user = getUser();
  const isAdmin = isStaff(user);
  const canTrade = hasCapability(user, "manual_orders") || isAdmin;
  const canIndicators =
    isAdmin || hasCapability(user, "indicators_library") || hasCapability(user, "indicators_editor");
  const [selectedSymbol, setSelectedSymbol] = useState("BTCUSDT");
  const [prices, setPrices] = useState<Map<string, LivePrice>>(new Map());
  const [streamConnected, setStreamConnected] = useState(false);
  const [streamError, setStreamError] = useState<string | undefined>();
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<"watch" | "gainers" | "losers">("watch");
  const [scripts, setScripts] = useState<IndicatorScript[]>([]);
  const [, setScriptErrors] = useState<Record<string, string>>({});
  const [dockTab, setDockTab] = useState<"watch" | "trade">("watch");
  const [marketCategory, setMarketCategory] = useState<"all" | "crypto" | "forex" | "commodities" | "indices">("all");
  const [dockOpen, setDockOpenState] = useState(false);
  const [rightDockOpen, setRightDockOpenState] = useState(false);
  const [rightTab, setRightTab] = useState<"order" | "positions">("order");
  const [selectedBroker, setSelectedBroker] = useState("binance");
  const [brokers, setBrokers] = useState<BrokerStatus[]>([]);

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
    setRightDockOpenState(loadRightDockOpen());
  }, []);

  const [ticketSide, setTicketSide] = useState<"buy" | "sell">("buy");
  const [orderType, setOrderType] = useState<"market" | "limit">("market");
  const [limitPrice, setLimitPrice] = useState("");
  const [qty, setQty] = useState("0.01");
  const [sl, setSl] = useState("");
  const [tp, setTp] = useState("");
  const [accounts, setAccounts] = useState<BrokerAccountPublic[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<number | "">("");
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [bottomTab, setBottomTab] = useState<"positions" | "orders" | "history">("positions");
  const [positions, setPositions] = useState<EnginePosition[]>([]);
  const [closingTicket, setClosingTicket] = useState<string | number | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [interval, setChartTf] = useState(() => loadChartPrefs().interval);
  const [pairStatus, setPairStatus] = useState<Map<string, PairMarketStatus>>(new Map());
  const [chartReady, setChartReady] = useState(false);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("q");
    if (q) {
      setSearch(q);
      setSearchOpen(true);
    }
  }, []);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const streamOkRef = useRef(false);
  const pendingPrices = useRef(new Map<string, LivePrice>());
  const flushTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const wsUrlIndex = useRef(0);

  useEffect(() => {
    let cancelled = false;

    function applyTickers(
      rows: Array<{
        pair?: string;
        symbol: string;
        price: number;
        change: number;
        volume?: number;
        quoteVolume?: number;
        high?: number;
        low?: number;
      }>
    ) {
      for (const row of rows) {
        const pair = row.pair || (row.symbol.endsWith("USDT") ? row.symbol : `${row.symbol}USDT`);
        const prev = pendingPrices.current.get(pair);
        pendingPrices.current.set(pair, {
          symbol: pair,
          price: row.price,
          change: row.change,
          volume: row.volume ?? prev?.volume,
          quoteVolume: row.quoteVolume ?? prev?.quoteVolume,
          high: row.high ?? prev?.high,
          low: row.low ?? prev?.low,
        });
      }
      setPrices(new Map(pendingPrices.current));
      if (!streamOkRef.current) {
        streamOkRef.current = true;
        setStreamConnected(true);
      }
      setStreamError(undefined);
    }

    async function loadTickers() {
      try {
        const rows = await fetchMarketTickers();
        if (cancelled) return;
        applyTickers(rows);
      } catch (err: unknown) {
        if (cancelled) return;
        if (!streamOkRef.current) {
          setStreamConnected(false);
          setStreamError(err instanceof Error ? err.message : "No se pudieron cargar los mercados");
        }
      }
    }

    void loadTickers();
    const pollId = setInterval(() => {
      if (!cancelled) void loadTickers();
    }, REST_POLL_MS);

    return () => {
      cancelled = true;
      clearInterval(pollId);
    };
  }, []);

  useEffect(() => {
    const streams = BINANCE_PAIRS.map((p) => `${p.symbol.toLowerCase()}@ticker`).join("/");

    function markStream(ok: boolean, error?: string) {
      if (ok) {
        if (!streamOkRef.current) {
          streamOkRef.current = true;
          setStreamConnected(true);
        }
        setStreamError(undefined);
      } else if (error && !streamOkRef.current) {
        setStreamError(error);
      }
    }

    function flushPrices() {
      flushTimer.current = undefined;
      setPrices(new Map(pendingPrices.current));
    }

    function schedulePriceFlush() {
      if (flushTimer.current) return;
      flushTimer.current = setTimeout(flushPrices, PRICE_FLUSH_MS);
    }

    function connect() {
      if (wsRef.current?.readyState === WebSocket.OPEN) return;

      const base = BINANCE_WS_URLS[wsUrlIndex.current % BINANCE_WS_URLS.length];
      const ws = new WebSocket(`${base}?streams=${streams}`);
      wsRef.current = ws;

      ws.onopen = () => markStream(true);

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          const d = msg.data ?? msg;
          if (!d.s) return;

          markStream(true);
          const prev = pendingPrices.current.get(d.s);
          pendingPrices.current.set(d.s, {
            symbol: d.s,
            price: parseFloat(d.c),
            change: parseFloat(d.P),
            volume: d.v != null ? parseFloat(d.v) : prev?.volume,
            quoteVolume: d.q != null ? parseFloat(d.q) : prev?.quoteVolume,
            high: d.h != null ? parseFloat(d.h) : prev?.high,
            low: d.l != null ? parseFloat(d.l) : prev?.low,
          });
          schedulePriceFlush();
        } catch {
          /* ignore */
        }
      };

      ws.onclose = () => {
        wsUrlIndex.current = (wsUrlIndex.current + 1) % BINANCE_WS_URLS.length;
        reconnectTimer.current = setTimeout(connect, 5000);
      };

      ws.onerror = () => {
        ws.close();
      };
    }

    connect();

    return () => {
      clearTimeout(reconnectTimer.current);
      clearTimeout(flushTimer.current);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, []);

  useEffect(() => {
    const prefs = loadChartPrefs();
    setSelectedSymbol(prefs.symbol);
    setScripts(loadIndicatorScripts());
    setChartReady(true);
    void hydrateIndicatorScripts().then((list) => {
      setScripts(list);
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadStatus() {
      try {
        const rows = await fetchMarketStatus();
        if (cancelled) return;
        setPairStatus(new Map(rows.map((row) => [row.symbol, row])));
      } catch {
        /* keep ticker-only health */
      }
    }
    void loadStatus();
    return () => {
      cancelled = true;
    };
  }, []);

  const loadAccounts = useCallback(async () => {
    const [accRes, brokerRes] = await Promise.all([
      api.brokerAccounts.list(),
      api.engine.brokers(),
    ]);
    if (accRes.success && Array.isArray(accRes.data)) setAccounts(accRes.data as BrokerAccountPublic[]);
    if (brokerRes.success && Array.isArray(brokerRes.data)) setBrokers(brokerRes.data);
  }, []);

  const loadPositions = useCallback(async () => {
    const res = await api.engine.positions();
    if (!res.success || !Array.isArray(res.data)) return;
    setPositions(
      (res.data as Record<string, unknown>[]).map((raw) => ({
        broker: String(raw.broker || ""),
        ticket: (raw.ticket as string | number) ?? "",
        symbol: String(raw.symbol || ""),
        side: String(raw.side || "buy"),
        quantity: Number(raw.quantity ?? raw.qty ?? 0),
        lot: raw.lot != null ? Number(raw.lot) : undefined,
        openPrice: Number(raw.openPrice ?? raw.entry ?? 0),
        currentPrice: Number(raw.currentPrice ?? raw.current ?? 0),
        profit: Number(raw.profit ?? raw.pnl ?? 0),
        sl: raw.sl != null ? Number(raw.sl) : undefined,
        tp: raw.tp != null ? Number(raw.tp) : undefined,
        openTime: typeof raw.openTime === "string" ? raw.openTime : undefined,
        comment: typeof raw.comment === "string" ? raw.comment : undefined,
        brokerAccountId: raw.brokerAccountId != null ? Number(raw.brokerAccountId) : undefined,
      }))
    );
  }, []);

  useEffect(() => {
    void loadAccounts();
    void loadPositions();
    const id = setInterval(() => void loadPositions(), 8000);
    return () => clearInterval(id);
  }, [loadAccounts, loadPositions]);

  const persistScripts = (next: IndicatorScript[]) => {
    setScripts(next);
    persistIndicatorScripts(next);
  };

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
  const isDemo = !selectedAccount || (selectedAccount.executionMode || "demo") === "demo";
  const canOperateAccount = Boolean(
    (selectedAccount && selectedAccount.status === "connected") ||
    isDemo
  );
  const isAccountConnected = canOperateAccount;
  const accountMode = (selectedAccount?.executionMode || "demo") === "live" ? "LIVE" : "DEMO";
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
          `Orden ${ticketSide === "buy" ? "Compra" : "Venta"} ${accountMode} enviada${
            data.ticket ? ` · #${data.ticket}` : ""
          }`
        );
        void loadPositions();
        setRightTab("positions");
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
            onClick={() => setMarketCategory(tab.id)}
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
        <button type="button" onClick={() => setSearchOpen((v) => !v)} aria-label="Buscar símbolo" className={`flex h-7 w-7 items-center justify-center rounded-lg transition ${searchOpen ? "text-gold bg-gold/10" : "text-white/40 hover:text-white"}`}>
          <ModuleGlyph id="search" className="h-3.5 w-3.5" />
        </button>
        <button type="button" onClick={() => setSortBy(sortBy === "gainers" ? "watch" : "gainers")} className={`h-7 w-7 text-[11px] font-bold ${sortBy === "gainers" ? "text-gold" : "text-white/40"}`}>↑</button>
        <button type="button" onClick={() => setSortBy(sortBy === "losers" ? "watch" : "losers")} className={`h-7 w-7 text-[11px] font-bold ${sortBy === "losers" ? "text-zinc-400" : "text-white/40"}`}>↓</button>
      </div>
      {searchOpen && (
        <div className="px-2 pb-2">
          <input
            autoFocus
            type="search"
            autoComplete="off"
            placeholder="BTC, EURUSD, XAU…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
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
          ? WATCH_GROUPS.filter(
              (g) => marketCategory === "all" || g.category === marketCategory
            ).map((group) => {
              const rows = filteredPairs.filter(group.match);
              if (!rows.length) return null;
              const collapsed = Boolean(collapsedGroups[group.id]);
              return (
                <div key={group.id}>
                  <button
                    type="button"
                    onClick={() => setCollapsedGroups((prev) => ({ ...prev, [group.id]: !prev[group.id] }))}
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
                        onSelect={() => selectPair(p.symbol)}
                      />
                    ))}
                </div>
              );
            })
          : filteredPairs.map((p) => (
              <WatchRow
                key={p.symbol}
                pair={p}
                live={prices.get(p.symbol)}
                selected={selectedSymbol === p.symbol}
                working={pairHealth(p, prices, pairStatus).working}
                admin={isAdmin}
                onSelect={() => selectPair(p.symbol)}
              />
            ))}
      </div>
    </div>
  );

  const rightDockContent = (
    <div className="flex h-full min-h-0 flex-1 flex-col bg-[#0a0a0a]">
      {/* Header with tabs */}
      <div className="flex items-center justify-between border-b border-white/10 px-3 py-2 shrink-0">
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => setRightTab("order")}
            className={`rounded-lg px-2.5 py-1 text-xs font-bold transition uppercase tracking-wider ${
              rightTab === "order"
                ? "bg-white/10 text-white"
                : "text-zinc-500 hover:text-white"
            }`}
          >
            Nueva orden
          </button>
          <button
            type="button"
            onClick={() => setRightTab("positions")}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold transition uppercase tracking-wider ${
              rightTab === "positions"
                ? "bg-white/10 text-white"
                : "text-zinc-500 hover:text-white"
            }`}
          >
            <span>Posiciones</span>
            {positions.length > 0 && (
              <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-500/20 px-1 text-[10px] font-bold text-emerald-400">
                {positions.length}
              </span>
            )}
          </button>
        </div>
        <button
          type="button"
          onClick={() => setRightDockOpen(false)}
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
          {/* Card identical to user's screenshot */}
          <div className="rounded-2xl border border-zinc-800/80 bg-zinc-950 p-5 space-y-4">
            <div>
              <h2 className="font-bold text-white text-base">Nueva orden</h2>
              <p className="text-[11px] text-zinc-500 mt-0.5">
                {accountMode === "LIVE"
                  ? "LIVE: esta orden sale al broker de verdad."
                  : "DEMO: precios reales, la orden no sale al exchange."}
              </p>
            </div>

            {/* Broker */}
            <div>
              <label className="mb-1 block text-xs text-zinc-500">Broker</label>
              <select
                value={selectedBroker}
                onChange={(e) => setSelectedBroker(e.target.value)}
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

            {/* Account selector */}
            {brokerAccounts.length > 0 && (
              <div>
                <label className="mb-1 block text-xs text-zinc-500">Cuenta</label>
                <select
                  value={selectedAccountId}
                  onChange={(e) => setSelectedAccountId(e.target.value ? Number(e.target.value) : "")}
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

            {/* Comprar / Vender buttons */}
            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setTicketSide("buy")}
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
                onClick={() => setTicketSide("sell")}
                className={`flex-1 rounded-xl py-2.5 text-sm font-bold transition ${
                  ticketSide === "sell"
                    ? "bg-[#dc2626] text-white shadow-md shadow-red-950/40"
                    : "bg-zinc-800 text-zinc-400 hover:text-white"
                }`}
              >
                Vender
              </button>
            </div>

            {/* Par */}
            <div>
              <label className="mb-1 block text-xs text-zinc-500">Par</label>
              <div className="border-b border-zinc-700/80 py-1.5 font-bold text-sm text-white">
                {formatMarketPair(selectedSymbol)}
              </div>
            </div>

            {/* Cantidad */}
            <div>
              <label className="mb-1 block text-xs text-zinc-500">
                {isMt5Pair ? "Lotes" : "Cantidad"}
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                placeholder={isMt5Pair ? "0.10" : "0.001"}
                className="w-full border-b border-zinc-700/80 bg-transparent py-1.5 font-mono text-sm text-white outline-none focus:border-emerald-500"
              />
              {!isMt5Pair && livePrice > 0 && Number(qty) > 0 && (
                <p className="mt-1 text-[11px] text-zinc-500">
                  ≈ ${formatUsd(Number(qty) * livePrice, 2)} USDT al precio actual
                </p>
              )}
            </div>

            {/* Stop loss / Take profit */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs text-zinc-500">Stop loss</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={sl}
                  onChange={(e) => setSl(e.target.value)}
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
                  onChange={(e) => setTp(e.target.value)}
                  placeholder="Opcional"
                  className="w-full border-b border-zinc-700/80 bg-transparent py-1.5 font-mono text-sm text-white outline-none focus:border-emerald-400"
                />
              </div>
            </div>

            {/* Summary Box */}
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

            {/* Action Button */}
            {canOperateAccount ? (
              <button
                type="button"
                onClick={() => void handleSubmitOrder()}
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
      ) : (
        <div className="flex-1 overflow-y-auto scrollbar-none p-4 space-y-3">
          {/* PnL Banner */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3 flex items-center justify-between">
            <div>
              <div className="text-[10px] uppercase font-bold tracking-wider text-zinc-500">P&L Total Abierto</div>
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
                onClick={() => setRightTab("order")}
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
                      <span className="text-[10px] text-zinc-600 block">P&L:</span>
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
                      onClick={() => void handleClosePosition(pos.broker, pos.ticket)}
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
      )}
    </div>
  );

  return (
    <ModuleGate moduleId="market">
    <div className="flex h-full w-full min-w-0 flex-col overflow-hidden bg-[#0a0a0a] text-white">
      <div className="flex h-10 shrink-0 items-center gap-3 border-b border-white/10 px-3">
        <button
          type="button"
          onClick={() => toggleDock()}
          className="hidden h-7 w-7 items-center justify-center text-white/45 hover:text-gold lg:inline-flex"
          aria-label={dockOpen ? "Ocultar panel" : "Mostrar panel"}
          title={dockOpen ? "Ocultar panel" : "Mostrar panel"}
        >
          {dockOpen ? "‹" : "›"}
        </button>
        <span className="font-mono text-sm font-bold text-white">{formatMarketPair(selectedSymbol)}</span>
        <span className={`font-mono text-lg font-black ${selectedUp ? "text-gold" : "text-zinc-500"}`}>
          {selectedPrice ? formatUsd(selectedPrice.price, digits) : "—"}
        </span>
        <span className={`font-mono text-xs font-bold ${selectedUp ? "text-gold" : "text-zinc-500"}`}>
          {selectedPrice ? `${selectedUp ? "+" : ""}${selectedPrice.change.toFixed(2)}%` : ""}
        </span>
        <span
          className={`hidden items-center gap-1.5 px-2 py-0.5 text-[10px] font-bold uppercase sm:inline-flex ${
            streamConnected ? "text-gold" : "text-zinc-500"
          }`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${streamConnected ? "animate-pulse bg-gold" : "bg-zinc-600"}`} />
          {streamConnected ? "Live" : "Offline"}
        </span>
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
        </div>
        <div className="ml-auto hidden gap-3 text-[10px] text-zinc-500 lg:flex items-center">
          <span>H <span className="font-mono text-zinc-200">{selectedPrice?.high ? formatUsd(selectedPrice.high, digits) : "—"}</span></span>
          <span>L <span className="font-mono text-zinc-200">{selectedPrice?.low ? formatUsd(selectedPrice.low, digits) : "—"}</span></span>
          <span>Vol <span className="font-mono text-gold">{formatCompact(selectedPrice?.quoteVolume || 0)}</span></span>

          {/* Right panel toggle button */}
          <button
            type="button"
            onClick={() => setRightDockOpen(!rightDockOpen)}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold transition border ${
              rightDockOpen
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-400"
                : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white hover:border-zinc-700"
            }`}
            title={rightDockOpen ? "Ocultar panel operativo" : "Abrir panel operativo"}
          >
            <span>Operar</span>
            {positions.length > 0 && (
              <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-500 px-1 text-[9px] font-bold text-black">
                {positions.length}
              </span>
            )}
            <span className="text-[10px]">{rightDockOpen ? "›" : "‹"}</span>
          </button>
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
        {/* Left Watchlist Sidebar */}
        <aside
          className={`hidden shrink-0 flex-col overflow-hidden border-r border-white/10 bg-[#0a0a0a] transition-[width] duration-200 lg:flex ${
            dockOpen ? "w-72" : "w-0 border-r-0"
          }`}
        >
          {dockOpen && (
            <>
              <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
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
            </>
          )}
        </aside>

        {/* Center: Chart + Bottom Positions */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="relative min-h-0 flex-1">
            {chartReady ? (
              <LiveChart
                symbol={selectedSymbol}
                interval={interval}
                fill
                scripts={scripts}
                onScriptsChange={persistScripts}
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
          <div className="shrink-0 border-t border-white/10 bg-[#0a0a0a]" style={{ maxHeight: "220px", display: "flex", flexDirection: "column" }}>
            {/* Tabs */}
            <div className="flex gap-4 border-b border-white/10 px-4 text-[11px] font-bold uppercase tracking-wider shrink-0">
              {(["positions", "orders", "history"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setBottomTab(t)}
                  className={`py-2 ${bottomTab === t ? "border-b-2 border-gold text-gold" : "text-zinc-600 hover:text-zinc-400"}`}
                >
                  {t === "positions" ? "Posiciones" : t === "orders" ? "Órdenes" : "Historial"}
                </button>
              ))}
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

            {/* Content */}
            <div className="overflow-y-auto scrollbar-none flex-1">
              {bottomTab === "positions" && (
                positions.length === 0 ? (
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
                        <th className="px-2 py-1.5"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {positions.map((pos) => (
                        <tr key={`${pos.broker}-${pos.ticket}`} className="border-b border-white/5 hover:bg-white/[0.02]">
                          <td className="px-3 py-2 font-medium text-white">{formatMarketPair(pos.symbol)}</td>
                          <td className={`px-2 py-2 font-bold ${pos.side === "buy" ? "text-emerald-400" : "text-red-400"}`}>
                            {pos.side === "buy" ? "▲ BUY" : "▼ SELL"}
                          </td>
                          <td className="px-2 py-2 text-right font-mono text-zinc-300">{formatUsd(pos.openPrice, priceDigits(pos.openPrice))}</td>
                          <td className="px-2 py-2 text-right font-mono text-zinc-300">{formatUsd(pos.currentPrice, priceDigits(pos.currentPrice))}</td>
                          <td className={`px-2 py-2 text-right font-mono font-bold ${pos.profit >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                            {pos.profit >= 0 ? "+" : ""}{formatUsd(pos.profit)}
                          </td>
                          <td className="px-2 py-2 text-right font-mono text-zinc-400">{pos.lot ?? pos.quantity}</td>
                          <td className="px-2 py-2 text-right">
                            <button
                              type="button"
                              onClick={() => void handleClosePosition(pos.broker, pos.ticket)}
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
                )
              )}
              {bottomTab !== "positions" && (
                <div className="px-4 py-4 text-center text-xs text-zinc-500">
                  {bottomTab === "orders" ? "Sin órdenes pendientes." : "Sin historial disponible."}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Dock: Operativas / Posiciones abiertas (Desktop) */}
        <aside
          className={`hidden shrink-0 flex-col overflow-hidden border-l border-white/10 bg-[#0a0a0a] transition-[width] duration-200 lg:flex ${
            rightDockOpen ? "w-[360px]" : "w-0 border-l-0"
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
          className={`fixed inset-y-0 right-0 z-40 flex w-[min(100%,22rem)] flex-col overflow-hidden border-l border-white/10 bg-[#0a0a0a] transition-transform duration-200 lg:hidden ${
            rightDockOpen ? "translate-x-0" : "translate-x-full"
          }`}
        >
          {rightDockContent}
        </aside>
      </div>
    </div>
    </ModuleGate>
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
        {working && pct != null ? `${up ? "+" : ""}${pct.toFixed(2)}%` : pair.category !== "crypto" ? "Direct" : "—"}
      </span>
    </button>
  );
}
