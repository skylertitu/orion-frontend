"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import LiveChart from "@/components/LiveChart";
import LucySignalsPanel from "@/components/LucySignalsPanel";
import SystemControlBoard from "@/components/SystemControlBoard";
import ModuleGate from "@/components/ModuleGate";
import PlanGate from "@/components/PlanGate";
import MotorIntegrations from "@/components/MotorIntegrations";
import JupiterMarketsPanel from "@/components/JupiterMarketsPanel";
import WalletBadge from "@/components/WalletBadge";
import { api, type BrokerAccountPublic, type BrokerStatus } from "@/lib/api";
import { getUser } from "@/lib/auth";
import { hasCapability } from "@/lib/plans";
import { isStaff } from "@/lib/roles";
import { toast } from "@/lib/toast";
import { loadUiPrefs, saveUiPrefs } from "@/lib/uiPrefs";
import { playTradeSound } from "@/lib/sound";
import { BINANCE_PAIRS, DEFAULT_SYMBOL, formatPair, fetchMarketTickers } from "@/lib/binance";
import { getMarketsForBroker, defaultSymbolForBroker, formatMarketPair, ALL_ORION_MARKETS } from "@/lib/markets";
import { loadChartPrefs, saveChartPrefs } from "@/lib/chartPrefs";
import { hydrateIndicatorScripts, persistIndicatorScripts } from "@/lib/indicatorSync";
import type { IndicatorScript } from "@/lib/indicatorScript";
import { ModuleGlyph } from "@/components/ModuleGlyph";
import { openCommandPalette } from "@/components/CommandPalette";

const inputClass =
  "w-full appearance-none border-b border-white/15 bg-transparent py-2 text-sm text-white outline-none focus:border-gold [color-scheme:dark]";

type EnginePosition = {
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
};

type LastOrder = {
  at: string;
  broker: string;
  symbol: string;
  side: string;
  amount: string;
  ticket?: string | number;
  price?: number;
};

function asNumber(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function normalizePosition(raw: Record<string, unknown>): EnginePosition {
  const side = String(raw.side || "").toLowerCase();
  return {
    broker: String(raw.broker || ""),
    ticket: (raw.ticket as string | number) ?? "",
    symbol: String(raw.symbol || ""),
    side: side === "sell" || side === "short" ? "sell" : "buy",
    quantity: asNumber(raw.quantity ?? raw.qty),
    lot: raw.lot != null ? asNumber(raw.lot) : undefined,
    openPrice: asNumber(raw.openPrice ?? raw.entry),
    currentPrice: asNumber(raw.currentPrice ?? raw.current),
    profit: asNumber(raw.profit ?? raw.pnl),
    sl: raw.sl != null ? asNumber(raw.sl) : undefined,
    tp: raw.tp != null ? asNumber(raw.tp) : undefined,
    openTime: typeof raw.openTime === "string" ? raw.openTime : undefined,
    comment: typeof raw.comment === "string" ? raw.comment : undefined,
    brokerAccountId: raw.brokerAccountId != null ? asNumber(raw.brokerAccountId) : undefined,
  };
}

function money(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return "—";
  return value.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function priceDigits(price: number): number {
  if (price >= 1000) return 2;
  if (price >= 1) return 4;
  return 6;
}

type MotorTab = "control" | "integraciones" | "operar" | "jupiter";

export default function TradingPage() {
  const user = getUser();
  const isAdmin = isStaff(user);
  const canJupiter = hasCapability(user, "jupiter_execute");
  const canSignals = hasCapability(user, "lucy_signals");
  const [tab, setTab] = useState<MotorTab>(
    isAdmin ? "control" : hasCapability(user, "manual_orders") ? "operar" : "jupiter"
  );
  const [symbol, setSymbol] = useState(DEFAULT_SYMBOL);
  const [broker, setBroker] = useState("binance");
  const [accountId, setAccountId] = useState<number | "">("");
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [quantity, setQuantity] = useState("");
  const [sl, setSl] = useState("");
  const [tp, setTp] = useState("");
  const [positions, setPositions] = useState<EnginePosition[]>([]);
  const [accounts, setAccounts] = useState<BrokerAccountPublic[]>([]);
  const [brokers, setBrokers] = useState<BrokerStatus[]>([]);
  const [scripts, setScripts] = useState<IndicatorScript[]>([]);
  const [livePrice, setLivePrice] = useState(0);
  const [loading, setLoading] = useState(false);
  const [closing, setClosing] = useState<string | null>(null);
  const [closingAll, setClosingAll] = useState(false);
  const [lastOrder, setLastOrder] = useState<LastOrder | null>(null);

  // Workspace y Layout Presets
  const [layoutPreset, setLayoutPreset] = useState<"standard" | "focus-chart">("standard");

  // One-Click Trading y Sonido
  const [oneClickTrading, setOneClickTrading] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);

  // Calculadora de Riesgo
  const [showRiskCalc, setShowRiskCalc] = useState(false);
  const [accountBalance, setAccountBalance] = useState("1000");
  const [riskPercent, setRiskPercent] = useState(1.0);

  const isMt = broker === "mt5";
  const [customSymbol, setCustomSymbol] = useState(false);
  const marketsForBroker = useMemo(() => getMarketsForBroker(broker), [broker]);

  function handleBrokerChange(next: string) {
    setBroker(next);
    const available = getMarketsForBroker(next);
    if (!available.some((m) => m.symbol === symbol)) {
      selectSymbol(defaultSymbolForBroker(next));
    }
  }

  // Leer símbolo y parámetros de señal si vienen desde la Command Palette, Señales o enlace directo
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const rawSymbol = params.get("symbol");
    if (rawSymbol) {
      const s = rawSymbol.trim().toUpperCase();
      setSymbol(s);
      saveChartPrefs({ symbol: s });
      const found = ALL_ORION_MARKETS.find((m) => m.symbol === s);
      if (found && found.brokers && found.brokers.length > 0) {
        setBroker(found.brokers[0]);
      }
    } else {
      const prefs = loadChartPrefs();
      setSymbol(prefs.symbol);
    }

    const rawAction = params.get("action")?.toLowerCase();
    if (rawAction === "buy" || rawAction === "sell") {
      setSide(rawAction as "buy" | "sell");
    }
    const rawSl = params.get("sl");
    if (rawSl) setSl(rawSl);
    const rawTp = params.get("tp");
    if (rawTp) setTp(rawTp);

    void hydrateIndicatorScripts().then(setScripts);
  }, []);

  // Atajos de teclado profesionales (Shift+B compra, Shift+S venta, Shift+C riesgo)
  useEffect(() => {
    function onTradingHotkeys(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;

      if (e.shiftKey && e.key.toLowerCase() === "b") {
        e.preventDefault();
        setSide("buy");
        toast.info("Compra seleccionada (Shift+B)");
      } else if (e.shiftKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        setSide("sell");
        toast.info("Venta seleccionada (Shift+S)");
      } else if (e.shiftKey && e.key.toLowerCase() === "c") {
        e.preventDefault();
        setShowRiskCalc((v) => !v);
      }
    }

    window.addEventListener("keydown", onTradingHotkeys);
    return () => window.removeEventListener("keydown", onTradingHotkeys);
  }, []);

  useEffect(() => {
    const raw = new URLSearchParams(window.location.search).get("tab");
    if (raw === "control" || raw === "integraciones" || raw === "operar" || raw === "jupiter") {
      if (!isAdmin && (raw === "control" || raw === "integraciones" || raw === "jupiter")) {
        setTab("operar");
        return;
      }
      if (raw === "jupiter" && !canJupiter) {
        setTab("operar");
        return;
      }
      setTab(raw);
    }
  }, [isAdmin, canJupiter]);

  function goTab(next: MotorTab) {
    setTab(next);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    window.history.replaceState({}, "", url);
  }

  const loadAccounts = useCallback(async () => {
    const [accRes, brokerRes] = await Promise.all([api.brokerAccounts.list(), api.engine.brokers()]);
    if (accRes.success && Array.isArray(accRes.data)) setAccounts(accRes.data);
    if (brokerRes.success && Array.isArray(brokerRes.data)) setBrokers(brokerRes.data);
  }, []);

  const loadPositions = useCallback(async () => {
    const res = await api.engine.positions();
    if (!res.success || !Array.isArray(res.data)) return;
    setPositions((res.data as Record<string, unknown>[]).map(normalizePosition));
  }, []);

  useEffect(() => {
    void loadAccounts();
    void loadPositions();
    const id = setInterval(() => void loadPositions(), 8000);
    return () => clearInterval(id);
  }, [loadAccounts, loadPositions]);

  useEffect(() => {
    let cancelled = false;
    async function loadPrice() {
      try {
        const rows = await fetchMarketTickers();
        const row = rows.find((r) => r.symbol === symbol || r.pair === symbol);
        if (!cancelled && row) setLivePrice(row.price);
      } catch {
        const res = await api.engine.price(broker, symbol);
        if (!cancelled && res.success && res.data?.price) setLivePrice(res.data.price);
      }
    }
    void loadPrice();
    const id = setInterval(() => void loadPrice(), 3000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [symbol, broker]);

  const brokerAccounts = useMemo(
    () => accounts.filter((a) => a.brokerId === broker),
    [accounts, broker]
  );
  const connectedAccounts = useMemo(
    () => accounts.filter((a) => a.status === "connected"),
    [accounts]
  );

  useEffect(() => {
    const primary = brokerAccounts.find((a) => a.isPrimary && a.status === "connected")
      || brokerAccounts.find((a) => a.status === "connected")
      || brokerAccounts[0];
    setAccountId(primary?.id ?? "");
  }, [broker, brokerAccounts]);

  const selectedAccount = brokerAccounts.find((a) => a.id === accountId);
  const isDemo = !selectedAccount || (selectedAccount.executionMode || "demo") === "demo";
  const canTrade = Boolean(
    (selectedAccount && selectedAccount.status === "connected") ||
    isDemo
  );
  const qty = parseFloat(quantity);
  const notional = Number.isFinite(qty) && livePrice > 0 ? qty * livePrice : 0;
  const openPnl = positions.reduce((sum, p) => sum + p.profit, 0);
  const brokerLabel = broker === "mt5" ? "MetaTrader 5" : broker === "bybit" ? "Bybit" : "Binance";

  // Cálculos dinámicos de gestión de riesgo
  const balanceNum = parseFloat(accountBalance) || 0;
  const maxRiskMoney = balanceNum * (riskPercent / 100);
  const slNum = parseFloat(sl) || 0;
  const tpNum = parseFloat(tp) || 0;

  const slDistance = livePrice > 0 && slNum > 0 ? Math.abs(livePrice - slNum) : 0;
  const slDistancePct = livePrice > 0 && slDistance > 0 ? (slDistance / livePrice) * 100 : 0;

  const suggestedQty = useMemo(() => {
    if (slDistance <= 0 || maxRiskMoney <= 0) return 0;
    if (isMt) {
      const isForex = !symbol.includes("XAU") && !symbol.includes("BTC");
      const lotVal = isForex ? maxRiskMoney / (slDistance * 100000) : maxRiskMoney / slDistance;
      return Math.max(0.01, parseFloat(lotVal.toFixed(2)));
    }
    const cryptoQty = maxRiskMoney / slDistance;
    return parseFloat(cryptoQty.toFixed(4));
  }, [slDistance, maxRiskMoney, isMt, symbol]);

  const riskRewardRatio = useMemo(() => {
    if (livePrice <= 0 || slNum <= 0 || tpNum <= 0) return null;
    const riskDist = Math.abs(livePrice - slNum);
    const rewardDist = Math.abs(tpNum - livePrice);
    if (riskDist <= 0) return null;
    return rewardDist / riskDist;
  }, [livePrice, slNum, tpNum]);

  function persistScripts(next: IndicatorScript[]) {
    setScripts(next);
    persistIndicatorScripts(next);
  }

  function selectSymbol(next: string) {
    setSymbol(next);
    saveChartPrefs({ symbol: next });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    if (!canTrade) {
      toast.error("Conecta una cuenta en Cuentas Broker antes de operar.");
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      toast.error(isMt ? "Indica el lote (por ejemplo 0.10)." : "Indica una cantidad válida.");
      return;
    }

    const accountMode = (selectedAccount?.executionMode || "demo") === "live" ? "LIVE" : "DEMO";
    const deskMode = loadUiPrefs().deskMode;
    if (deskMode === "demo" && accountMode === "LIVE") {
      toast.error("El desk está en DEMO. Pasa a Real en la barra o usa una cuenta DEMO.");
      return;
    }
    if (deskMode === "live" && accountMode === "DEMO") {
      toast.info("Desk en Real, pero esta cuenta sigue en DEMO. La orden será simulada.");
    }

    const mode = accountMode;
    const skipConfirm = oneClickTrading && mode !== "LIVE";
    if (!skipConfirm && (mode === "LIVE" || loadUiPrefs().confirmOrders)) {
      const ok = window.confirm(
        `¿Enviar ${side === "buy" ? "COMPRA" : "VENTA"} ${mode} de ${qty} ${symbol} en ${brokerLabel}?`
      );
      if (!ok) return;
    }

    setLoading(true);
    const payload = {
      broker,
      symbol,
      side,
      comment: "Orion Motor Trading",
      brokerAccountId: typeof accountId === "number" ? accountId : undefined,
      sl: sl ? Number(sl) : undefined,
      tp: tp ? Number(tp) : undefined,
      ...(isMt ? { lot: qty } : { quantity: qty }),
    };
    const res = await api.engine.order(payload);
    if (res.success) {
      playTradeSound(side);
      const data = (res.data || {}) as { ticket?: string | number; executedPrice?: number };
      toast.success(
        `${side === "buy" ? "Compra" : "Venta"} ${(selectedAccount?.executionMode || "demo") === "live" ? "enviada" : "DEMO"} · ${brokerLabel}${data.ticket ? ` · ticket ${data.ticket}` : ""}`
      );
      setLastOrder({
        at: new Date().toISOString(),
        broker: brokerLabel,
        symbol,
        side,
        amount: isMt ? `${qty} lotes` : `${qty} ${formatPair(symbol).split("/")[0]}`,
        ticket: data.ticket,
        price: data.executedPrice || livePrice,
      });
      setQuantity("");
      setSl("");
      setTp("");
      void loadPositions();
    } else {
      playTradeSound("error");
      toast.error(res.error || "El broker rechazó la orden");
    }
    setLoading(false);
  }

  async function applyBreakeven(pos: EnginePosition) {
    if (!pos.openPrice) return;
    setSl(String(pos.openPrice));
    playTradeSound("click", true);
    if (pos.ticket) {
      try {
        const res = await api.engine.modifyPosition(pos.broker, pos.ticket, {
          sl: pos.openPrice,
          brokerAccountId: pos.brokerAccountId,
        });
        if (res.success) {
          toast.success(`Stop Loss fijado a Breakeven ($${money(pos.openPrice)}) en el servidor`);
          void loadPositions();
          return;
        }
      } catch {
        // Fallback al valor puesto en el formulario
      }
    }
    toast.success(`Stop Loss fijado al precio de entrada ($${money(pos.openPrice)}) para ${formatPair(pos.symbol)}`);
  }

  async function closePosition(pos: EnginePosition) {
    if (!pos.ticket) return;
    if (!oneClickTrading && (loadUiPrefs().confirmOrders || (selectedAccount?.executionMode || "demo") === "live")) {
      const ok = window.confirm(`¿Cerrar ${formatPair(pos.symbol)} ticket ${pos.ticket}?`);
      if (!ok) return;
    }
    const key = `${pos.broker}-${pos.ticket}`;
    setClosing(key);
    const res = await api.engine.closePosition(pos.broker, pos.ticket);
    if (res.success) {
      playTradeSound("close");
      toast.success(`Posición ${formatPair(pos.symbol)} cerrada`);
      void loadPositions();
    } else {
      playTradeSound("error");
      toast.error(res.error || "No se pudo cerrar la posición");
    }
    setClosing(null);
  }

  async function closeAllPositions() {
    if (positions.length === 0) return;
    const ok = window.confirm(
      `¿Cerrar de emergencia TODAS las ${positions.length} posiciones abiertas?\nP&L estimado actual: $${money(openPnl)}`
    );
    if (!ok) return;

    setClosingAll(true);
    try {
      const res = await api.engine.closeAllPositions(
        undefined,
        selectedAccount?.id
      );
      if (res.success && res.data) {
        playTradeSound("close");
        toast.info(
          `Cierre masivo: ${res.data.closed} de ${res.data.total} posiciones cerradas${
            res.data.failed > 0 ? ` (${res.data.failed} fallaron)` : ""
          }`
        );
      } else {
        playTradeSound("error");
        toast.error(res.error || "Error en el servidor al ejecutar cierre masivo");
      }
    } catch (e: any) {
      playTradeSound("error");
      toast.error(e?.message || "Error de red en cierre masivo");
    }
    await loadPositions();
    setClosingAll(false);
  }

  return (
    <PlanGate anyOf={["manual_orders", "jupiter_execute", "lucy_control"]}>
    <div className="flex w-full min-w-0 flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">Motor</h1>
          <p className="mt-1 max-w-lg text-sm text-white/45">
            {isAdmin
              ? "Estado, integraciones y órdenes. CEX queda como extra; Jupiter es el rail on-chain."
              : canJupiter
                ? "Órdenes CEX y swaps Jupiter (Solana). Elige la pestaña que necesites."
                : "Elige cuenta, par y cantidad. Envía la orden y síguela en la gráfica."}
          </p>
        </div>
        <WalletBadge />
      </div>

      <div className="flex flex-wrap gap-6 border-b border-white/10 pb-2">
        {(isAdmin
          ? [
              { id: "control" as const, label: "Control" },
              { id: "integraciones" as const, label: "Integraciones" },
              { id: "operar" as const, label: "Operar" },
              ...(canJupiter ? [{ id: "jupiter" as const, label: "Jupiter" }] : []),
            ]
          : [
              ...(hasCapability(user, "manual_orders")
                ? [{ id: "operar" as const, label: "Operar" }]
                : []),
              ...(canJupiter ? [{ id: "jupiter" as const, label: "Jupiter" }] : []),
            ]
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => goTab(item.id)}
            className={`pb-2 text-[13px] transition ${
              tab === item.id
                ? "border-b border-gold text-white"
                : "border-b border-transparent text-white/45 hover:text-white"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {isAdmin && tab === "control" && <SystemControlBoard />}
      {isAdmin && tab === "integraciones" && <MotorIntegrations />}
      {tab === "jupiter" && canJupiter && (
        <ModuleGate moduleId="jupiter">
          <JupiterMarketsPanel />
        </ModuleGate>
      )}
      {tab === "operar" && hasCapability(user, "manual_orders") && (
      <ModuleGate moduleId="trading">

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="P&L abierto"
          value={openPnl === 0 && positions.length === 0 ? "—" : `$${money(openPnl)}`}
          hint={`${positions.length} posición${positions.length === 1 ? "" : "es"}`}
          tone={openPnl > 0 ? "up" : openPnl < 0 ? "down" : "neutral"}
        />
        <StatCard
          label="Cuentas listas"
          value={`${connectedAccounts.length}/${accounts.length || 0}`}
          hint={
            connectedAccounts.length
              ? connectedAccounts.some((a) => (a.executionMode || "demo") === "live")
                ? "Hay al menos una cuenta LIVE"
                : "Listas en DEMO"
              : "Conecta un broker primero"
          }
        />
        <StatCard
          label="Par activo"
          value={formatPair(symbol)}
          hint={livePrice > 0 ? `$${money(livePrice, priceDigits(livePrice))}` : "Cargando precio"}
        />
      </div>

      {!connectedAccounts.length && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          No hay cuentas conectadas. Ve a{" "}
          <Link href="/cuentas" className="font-bold underline">
            Cuentas Broker
          </Link>{" "}
          y prueba la conexión antes de comprar o vender.
        </div>
      )}

      {/* Barra de Workspace y Atajos de Teclado */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-zinc-950/60 p-3 backdrop-blur-xl">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wider">Workspace:</span>
          <div className="flex rounded-xl border border-white/10 bg-white/5 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setLayoutPreset("standard")}
              className={`rounded-lg px-3 py-1 font-medium transition ${
                layoutPreset === "standard"
                  ? "bg-gold text-black font-bold shadow-sm"
                  : "text-white/60 hover:text-white"
              }`}
            >
              <span className="flex items-center gap-1.5">
                <ModuleGlyph id="monitor" className="h-3.5 w-3.5" />
                Estándar
              </span>
            </button>
            <button
              type="button"
              onClick={() => setLayoutPreset("focus-chart")}
              className={`rounded-lg px-3 py-1 font-medium transition ${
                layoutPreset === "focus-chart"
                  ? "bg-gold text-black font-bold shadow-sm"
                  : "text-white/60 hover:text-white"
              }`}
            >
              <span className="flex items-center gap-1.5">
                <ModuleGlyph id="chart" className="h-3.5 w-3.5" />
                Enfoque Gráfico
              </span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-white/50">
          <span className="hidden sm:inline">Atajos:</span>
          <span className="rounded border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-zinc-300">
            Shift+B <span className="text-emerald-400 font-bold">Compra</span>
          </span>
          <span className="rounded border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-zinc-300">
            Shift+S <span className="text-red-400 font-bold">Venta</span>
          </span>
          <span className="rounded border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-zinc-300">
            Shift+C <span className="text-gold font-bold">Riesgo</span>
          </span>
          <button
            type="button"
            onClick={openCommandPalette}
            className="flex items-center gap-1 rounded border border-gold/30 bg-gold/10 px-2 py-0.5 font-mono text-gold hover:bg-gold/20"
          >
            <ModuleGlyph id="search" className="h-3 w-3" />
            <span>Buscar activo</span>
            <span className="opacity-70">(⌘K)</span>
          </button>
        </div>
      </div>

      <div
        className={
          layoutPreset === "focus-chart"
            ? "flex flex-col gap-4"
            : "grid gap-4 xl:grid-cols-[360px_minmax(0,1fr)]"
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-zinc-800/80 bg-zinc-950 p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-bold text-white">Nueva orden</h2>
              <p className="text-[11px] text-zinc-500">
                {(selectedAccount?.executionMode || "demo") === "live"
                  ? "LIVE: esta orden sale al broker de verdad."
                  : "DEMO: precios reales, la orden no sale al exchange."}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const next = !soundEnabled;
                  setSoundEnabled(next);
                  saveUiPrefs({ toastSound: next });
                  if (next) playTradeSound("click", true);
                  toast.info(next ? "Sonido de trading activado" : "Sonido de trading desactivado");
                }}
                className={`flex h-7 w-7 items-center justify-center rounded-lg border text-xs transition ${
                  soundEnabled
                    ? "border-gold/40 bg-gold/15 text-gold"
                    : "border-white/10 bg-white/5 text-white/40 hover:text-white"
                }`}
                title={soundEnabled ? "Desactivar sonido de trading" : "Activar sonido de trading"}
              >
                {soundEnabled ? (
                  <ModuleGlyph id="speaker" className="h-3.5 w-3.5 text-gold" />
                ) : (
                  <ModuleGlyph id="speaker-mute" className="h-3.5 w-3.5 text-white/40" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = !oneClickTrading;
                  setOneClickTrading(next);
                  if (next) playTradeSound("click", true);
                  toast.info(next ? "One-Click activo: ejecución rápida sin diálogo" : "One-Click desactivado");
                }}
                className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-bold transition ${
                  oneClickTrading
                    ? "border-amber-400/50 bg-amber-400/20 text-amber-300 shadow-sm shadow-amber-500/20"
                    : "border-white/10 bg-white/5 text-white/40 hover:text-white"
                }`}
                title="Ejecutar órdenes sin diálogo de confirmación adicional"
              >
                <ModuleGlyph id="bolt" className="h-3 w-3" />
                <span>1-Click</span>
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs text-zinc-500">Broker</label>
            <select
              value={broker}
              onChange={(e) => handleBrokerChange(e.target.value)}
              className={inputClass}
            >
              <option value="binance">Binance</option>
              <option value="bybit">Bybit</option>
              <option value="mt5">MetaTrader 5</option>
            </select>
            <p className="mt-1 text-[11px] text-zinc-600">
              {brokers.find((b) => b.id === broker)?.message
                || (selectedAccount?.status === "connected" ? "Cuenta conectada" : "Sin cuenta lista")}
            </p>
          </div>

          {brokerAccounts.length > 0 && (
            <div>
              <label className="mb-1 block text-xs text-zinc-500">Cuenta</label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value ? Number(e.target.value) : "")}
                className={inputClass}
              >
                {brokerAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.accountName} · {(acc.executionMode || "demo") === "live" ? "LIVE" : "DEMO"} · {acc.status}
                    {acc.isPrimary ? " · principal" : ""}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setSide("buy")}
              className={`flex-1 rounded-xl py-2.5 text-sm font-bold ${
                side === "buy" ? "bg-emerald-600 text-white" : "bg-zinc-800 text-zinc-400"
              }`}
            >
              Comprar
            </button>
            <button
              type="button"
              onClick={() => setSide("sell")}
              className={`flex-1 rounded-xl py-2.5 text-sm font-bold ${
                side === "sell" ? "bg-red-600 text-white" : "bg-zinc-800 text-zinc-400"
              }`}
            >
              Vender
            </button>
          </div>

          <div>
            <label className="mb-1 block text-xs text-zinc-500">Par</label>
            <select value={symbol} onChange={(e) => selectSymbol(e.target.value)} className={inputClass}>
              {BINANCE_PAIRS.map((p) => (
                <option key={p.symbol} value={p.symbol}>
                  {formatPair(p.symbol)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs text-zinc-500">{isMt ? "Lotes" : "Cantidad"}</label>
            <input
              type="number"
              step="any"
              min="0"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              placeholder={isMt ? "0.10" : "0.001"}
              required
              className={inputClass}
            />
            {!isMt && livePrice > 0 && Number.isFinite(qty) && qty > 0 && (
              <p className="mt-1 text-[11px] text-zinc-500">≈ ${money(notional)} USDT al precio actual</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs text-zinc-500">Stop loss</label>
              <input type="number" step="any" min="0" value={sl} onChange={(e) => setSl(e.target.value)} placeholder="Opcional" className={inputClass} />
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-500">Take profit</label>
              <input type="number" step="any" min="0" value={tp} onChange={(e) => setTp(e.target.value)} placeholder="Opcional" className={inputClass} />
            </div>
          </div>

          {/* Ratio Riesgo / Beneficio (R:R) */}
          {riskRewardRatio !== null && (
            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs">
              <span className="text-zinc-400">Ratio Riesgo / Beneficio:</span>
              <span
                className={`font-mono font-bold ${
                  riskRewardRatio >= 2
                    ? "text-emerald-400"
                    : riskRewardRatio >= 1
                      ? "text-amber-400"
                      : "text-red-400"
                }`}
              >
                1 : {riskRewardRatio.toFixed(2)} ({riskRewardRatio >= 2 ? "Excelente" : riskRewardRatio >= 1 ? "Equilibrado" : "Desfavorable"})
              </span>
            </div>
          )}

          {/* Calculadora de Riesgo Inteligente */}
          <div className="rounded-xl border border-gold/30 bg-gold/5 p-3">
            <button
              type="button"
              onClick={() => setShowRiskCalc((v) => !v)}
              className="flex w-full items-center justify-between text-left text-xs font-semibold text-gold"
            >
              <span className="flex items-center gap-1.5">
                <ModuleGlyph id="calculator" className="h-3.5 w-3.5" />
                <span>Calculadora de Riesgo</span>
                <span className="rounded bg-gold/20 px-1.5 py-0.5 text-[10px]">{riskPercent}% riesgo</span>
              </span>
              <span className="text-[11px] text-gold/70">{showRiskCalc ? "Ocultar" : "Configurar"}</span>
            </button>

            {showRiskCalc && (
              <div className="mt-3 space-y-3 border-t border-gold/20 pt-3 text-xs">
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-400">Capital de la cuenta (USD)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={accountBalance}
                    onChange={(e) => setAccountBalance(e.target.value)}
                    className={inputClass}
                    placeholder="1000"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] text-zinc-400">Porcentaje a arriesgar</label>
                  <div className="flex gap-1.5">
                    {[0.5, 1.0, 2.0, 3.0, 5.0].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => setRiskPercent(pct)}
                        className={`flex-1 rounded-lg py-1 text-[11px] font-bold transition ${
                          riskPercent === pct
                            ? "bg-gold text-black"
                            : "bg-white/10 text-white hover:bg-white/20"
                        }`}
                      >
                        {pct}%
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-lg bg-black/40 p-2.5 space-y-1 font-mono text-[11px]">
                  <div className="flex justify-between text-zinc-400">
                    <span>Riesgo máx.:</span>
                    <span className="font-bold text-white">${money(maxRiskMoney)}</span>
                  </div>
                  {slDistance > 0 ? (
                    <>
                      <div className="flex justify-between text-zinc-400">
                        <span>Distancia SL:</span>
                        <span className="text-zinc-200">
                          ${money(slDistance, priceDigits(slDistance))} ({slDistancePct.toFixed(2)}%)
                        </span>
                      </div>
                      <div className="flex justify-between text-zinc-400">
                        <span>{isMt ? "Lotes sugeridos:" : "Cantidad sugerida:"}</span>
                        <span className="font-bold text-gold">{suggestedQty}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setQuantity(String(suggestedQty));
                          toast.success(`Cantidad sugerida aplicada: ${suggestedQty}`);
                        }}
                        className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg bg-gold/20 py-1.5 text-center text-[11px] font-bold text-gold hover:bg-gold/30"
                      >
                        <ModuleGlyph id="check" className="h-3 w-3" />
                        <span>Aplicar {suggestedQty} {isMt ? "lotes" : "a la orden"}</span>
                      </button>
                    </>
                  ) : (
                    <p className="text-[10px] text-zinc-500 italic">
                      Ingresa un valor en &quot;Stop loss&quot; para calcular el tamaño exacto.
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          {oneClickTrading && (
            <div className="flex items-center gap-1.5 rounded-lg border border-amber-400/30 bg-amber-400/10 px-2.5 py-1.5 text-[11px] text-amber-300">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse" />
              <span>One-Click activo: se enviará al pulsar sin confirmación adicional</span>
            </div>
          )}

          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 px-3 py-3 text-xs text-zinc-300">
            Vas a <span className={side === "buy" ? "font-bold text-emerald-400" : "font-bold text-red-400"}>{side === "buy" ? "COMPRAR" : "VENDER"}</span>{" "}
            {quantity || "—"} {isMt ? "lotes" : formatPair(symbol)} en <span className="font-semibold text-white">{brokerLabel}</span>
            {livePrice > 0 ? ` @ $${money(livePrice, priceDigits(livePrice))}` : ""}.
          </div>

          <button
            type="submit"
            disabled={loading || !canTrade}
            className={`w-full rounded-xl py-3 text-sm font-bold disabled:opacity-40 ${
              side === "buy" ? "bg-emerald-600 text-white hover:bg-emerald-500 shadow-lg shadow-emerald-950/30" : "bg-red-600 text-white hover:bg-red-500 shadow-lg shadow-red-950/30"
            }`}
          >
            {loading
              ? "Enviando al broker..."
              : !canTrade
                ? "Conecta una cuenta en /cuentas"
                : side === "buy"
                  ? `Enviar compra (${(selectedAccount?.executionMode || "demo").toUpperCase()})`
                  : `Enviar venta (${(selectedAccount?.executionMode || "demo").toUpperCase()})`}
          </button>
        </form>

        <div className="min-w-0 space-y-4">
          <LiveChart
            symbol={symbol}
            height={layoutPreset === "focus-chart" ? 520 : 380}
            scripts={scripts}
            onScriptsChange={persistScripts}
          />
          {lastOrder && (
            <div className="rounded-2xl border border-gold/20 bg-gold/5 px-4 py-3 text-sm">
              <div className="text-[11px] font-bold uppercase tracking-wider text-gold">Última orden</div>
              <div className="mt-1 text-white">
                {lastOrder.side === "buy" ? "Compra" : "Venta"} {lastOrder.amount} de {formatPair(lastOrder.symbol)} en {lastOrder.broker}
                {lastOrder.price ? ` @ $${money(lastOrder.price, priceDigits(lastOrder.price))}` : ""}
                {lastOrder.ticket ? ` · ticket ${lastOrder.ticket}` : ""}
              </div>
              <div className="text-[11px] text-zinc-500">{new Date(lastOrder.at).toLocaleString("es")}</div>
            </div>
          )}
        </div>
      </div>

      <section className="rounded-2xl border border-zinc-800/80 bg-zinc-950 p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-3">
          <div>
            <h2 className="font-bold text-white">Posiciones abiertas</h2>
            <p className="text-[11px] text-zinc-500">Lo que el broker reporta ahora mismo. Puedes cerrar desde aquí.</p>
          </div>
          <div className="flex items-center gap-2">
            {positions.length >= 2 && (
              <button
                type="button"
                disabled={closingAll}
                onClick={closeAllPositions}
                className="flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 py-1 text-xs font-bold text-red-300 transition hover:bg-red-500/20 disabled:opacity-40"
              >
                <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
                {closingAll ? "Cerrando lote..." : `Cerrar todas (${positions.length})`}
              </button>
            )}
            <span className="rounded-md border border-zinc-700 px-2 py-0.5 font-mono text-xs text-zinc-300">
              {positions.length}
            </span>
          </div>
        </div>

        {positions.length === 0 ? (
          <p className="py-8 text-center text-sm text-zinc-500">
            No hay posiciones abiertas. Cuando envíes una orden, aparecerá aquí con su P&L.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="text-[10px] uppercase tracking-wider text-zinc-500">
                <tr className="border-b border-zinc-800">
                  <th className="px-3 py-2">Par</th>
                  <th className="px-3 py-2">Lado</th>
                  <th className="px-3 py-2">Cantidad</th>
                  <th className="px-3 py-2">Entrada</th>
                  <th className="px-3 py-2">Actual</th>
                  <th className="px-3 py-2">P&L</th>
                  <th className="px-3 py-2">SL / TP</th>
                  <th className="px-3 py-2">Broker</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {positions.map((pos) => {
                  const key = `${pos.broker}-${pos.ticket}-${pos.symbol}`;
                  const digits = priceDigits(pos.currentPrice || pos.openPrice);
                  return (
                    <tr key={key} className="border-b border-zinc-900 hover:bg-zinc-900/40">
                      <td className="px-3 py-3 font-bold text-white">{formatPair(pos.symbol)}</td>
                      <td className="px-3 py-3">
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                            pos.side === "buy"
                              ? "border border-emerald-500/30 bg-emerald-500/15 text-emerald-400"
                              : "border border-red-500/30 bg-red-500/15 text-red-400"
                          }`}
                        >
                          {pos.side === "buy" ? "COMPRA" : "VENTA"}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-zinc-300">
                        {pos.lot ? `${pos.lot} lot` : pos.quantity || "—"}
                      </td>
                      <td className="px-3 py-3 text-zinc-300">{money(pos.openPrice, digits)}</td>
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
                              onClick={() => applyBreakeven(pos)}
                              className="rounded-lg border border-gold/30 bg-gold/10 px-2 py-1 text-[10px] font-bold text-gold transition hover:bg-gold/20"
                              title="Fijar Stop Loss al precio de entrada para asegurar la operación (Breakeven)"
                            >
                              BE
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={!pos.ticket || closing === `${pos.broker}-${pos.ticket}`}
                            onClick={() => void closePosition(pos)}
                            className="rounded-lg border border-zinc-700 px-2 py-1 text-[10px] font-bold uppercase text-zinc-300 hover:border-red-500/40 hover:text-red-400 disabled:opacity-40"
                          >
                            {closing === `${pos.broker}-${pos.ticket}` ? "Cerrando..." : "Cerrar"}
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

      {canSignals && (
        <LucySignalsPanel
          onSelectSignal={(sig) => {
            selectSymbol(sig.symbol);
            setSide(sig.action);
            if (sig.sl) setSl(String(sig.sl));
            if (sig.tp) setTp(String(sig.tp));
            playTradeSound("click", true);
            toast.success(`Señal de ${formatPair(sig.symbol)} (${sig.action.toUpperCase()}) cargada en la orden`);
            window.scrollTo({ top: 380, behavior: "smooth" });
          }}
        />
      )}
      </ModuleGate>
      )}
    </div>
    </PlanGate>
  );
}

function StatCard({
  label,
  value,
  hint,
  tone = "neutral",
}: {
  label: string;
  value: string;
  hint: string;
  tone?: "up" | "down" | "neutral";
}) {
  const valueClass =
    tone === "up" ? "text-emerald-400" : tone === "down" ? "text-red-400" : "text-white";
  return (
    <div className="rounded-2xl border border-zinc-800/80 bg-[#0a0d16] p-4">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">{label}</div>
      <div className={`mt-1 font-mono text-xl font-bold ${valueClass}`}>{value}</div>
      <div className="mt-1 text-[11px] text-zinc-500">{hint}</div>
    </div>
  );
}
