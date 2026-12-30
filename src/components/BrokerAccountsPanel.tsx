"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  api,
  BrokerAccountPublic,
  type BrokerStatus,
  type IntegrationPublicView,
  type StrategyRecord,
} from "@/lib/api";
import { fetchMarketStatus, type PairMarketStatus } from "@/lib/binance";
import { COMMODITY_MARKETS, CRYPTO_MARKETS, FOREX_MARKETS, INDEX_MARKETS } from "@/lib/markets";
import { getUser } from "@/lib/auth";
import { toast } from "@/lib/toast";
import { confirmAction } from "@/lib/confirm";
import FloatingModal from "@/components/FloatingModal";
import { ModuleGlyph } from "@/components/ModuleGlyph";
import PlatformLogo from "@/components/PlatformLogo";
import ConnectedMarketsList from "@/components/ConnectedMarketsList";
import SignalChannelsPanel from "@/components/SignalChannelsPanel";

type ConnectionsTab = "markets" | "brokers" | "channels" | "bot";

// Definición enriquecida de servicios de trading soportados
interface ServiceConfig {
  id: string;
  name: string;
  group: "broker" | "manager";
  category: string;
  connectionMethod: string;
  marketsSummary: string;
  shortDesc: string;
  accentColor: string;
  badgeBg: string;
  badgeBorder: string;
  iconText: string;
}

const SERVICES: ServiceConfig[] = [
  {
    id: "binance",
    name: "Binance",
    group: "broker",
    category: "Cripto Spot & Futuros",
    connectionMethod: "API Keys · Puente 24/7",
    marketsSummary: `${CRYPTO_MARKETS.length} pares Cripto`,
    shortDesc: "Opera pares como BTC, ETH y SOL con tus API Keys en tiempo real.",
    accentColor: "#f59e0b",
    badgeBg: "bg-amber-500/10",
    badgeBorder: "border-amber-500/30",
    iconText: "BN",
  },
  {
    id: "mt5",
    name: "MetaTrader 5",
    group: "broker",
    category: "Forex, Metales e Índices",
    connectionMethod: "Puente Nativo · 24/7",
    marketsSummary: `${FOREX_MARKETS.length + COMMODITY_MARKETS.length + INDEX_MARKETS.length} mercados Forex/CFD`,
    shortDesc: "Conexión nativa de escritorio en Windows con tu cuenta de broker. Sin robots ni EAs.",
    accentColor: "#10b981",
    badgeBg: "bg-emerald-500/10",
    badgeBorder: "border-emerald-500/30",
    iconText: "MT5",
  },
  {
    id: "bybit",
    name: "Bybit",
    group: "broker",
    category: "Criptoactivos & Derivados",
    connectionMethod: "API Keys · Puente 24/7",
    marketsSummary: `${CRYPTO_MARKETS.length} pares Cripto`,
    shortDesc: "Conexión directa mediante API para contratos perpetuos y mercado Spot en Bybit.",
    accentColor: "#f97316",
    badgeBg: "bg-orange-500/10",
    badgeBorder: "border-orange-500/30",
    iconText: "BY",
  },
  {
    id: "tradingview",
    name: "TradingView",
    group: "manager",
    category: "Alertas & Webhooks",
    connectionMethod: "Webhook JSON · 24/7",
    marketsSummary: "Enruta señales a tus brokers conectados",
    shortDesc: "Recibe señales automáticas de tus indicadores y estrategias vía Webhooks cifrados.",
    accentColor: "#3b82f6",
    badgeBg: "bg-blue-500/10",
    badgeBorder: "border-blue-500/30",
    iconText: "TV",
  },
];

const FUTURE_SERVICES: Array<{
  id: string;
  name: string;
  category: string;
  connectionMethod: string;
  accentColor: string;
  badgeBg: string;
  badgeBorder: string;
  iconText: string;
}> = [
  {
    id: "okx",
    name: "OKX",
    category: "Cripto Spot & Perpetuos",
    connectionMethod: "API Keys · REST / WS",
    accentColor: "#e4e4e7",
    badgeBg: "bg-white/[0.06]",
    badgeBorder: "border-white/15",
    iconText: "OKX",
  },
  {
    id: "oanda",
    name: "OANDA",
    category: "Forex & Commodities",
    connectionMethod: "REST API v20",
    accentColor: "#38bdf8",
    badgeBg: "bg-sky-500/10",
    badgeBorder: "border-sky-500/25",
    iconText: "OA",
  },
  {
    id: "ctrader",
    name: "cTrader",
    category: "Forex & CFDs",
    connectionMethod: "Open API · OAuth",
    accentColor: "#a855f7",
    badgeBg: "bg-purple-500/10",
    badgeBorder: "border-purple-500/25",
    iconText: "cT",
  },
  {
    id: "ibkr",
    name: "Interactive Brokers",
    category: "Acciones & Futuros",
    connectionMethod: "Client Portal Gateway",
    accentColor: "#ef4444",
    badgeBg: "bg-red-500/10",
    badgeBorder: "border-red-500/25",
    iconText: "IB",
  },
];

const POPULAR_SERVERS = [
  "Exness-Real",
  "ICMarketsSC-Live",
  "FTMO-Server",
  "Deriv-Server",
  "XMGlobal-Real",
];

const emptyForm = {
  brokerId: "binance",
  accountName: "",
  accountType: "spot",
  environment: "mainnet",
  executionMode: "live" as const,
  apiKey: "",
  apiSecret: "",
  mtLogin: "",
  mtPassword: "",
  mtServer: "",
  isPrimary: false,
};

export default function BrokerAccountsPanel() {
  const [accounts, setAccounts] = useState<BrokerAccountPublic[]>([]);
  const [statuses, setStatuses] = useState<BrokerStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [testingId, setTestingId] = useState<number | null>(null);
  const [quickLinkingMt5, setQuickLinkingMt5] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [showPassword, setShowPassword] = useState(false);
  const [showApiSecret, setShowApiSecret] = useState(false);
  const [mt5ManualCreds, setMt5ManualCreds] = useState(false);
  const [showTemplateAccordion, setShowTemplateAccordion] = useState(false);
  const [showTvModal, setShowTvModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<ConnectionsTab>("brokers");
  const [marketStatuses, setMarketStatuses] = useState<PairMarketStatus[]>([]);
  const [loadingMarketStatuses, setLoadingMarketStatuses] = useState(true);
  const [strategies, setStrategies] = useState<StrategyRecord[]>([]);
  const [integrations, setIntegrations] = useState<IntegrationPublicView[]>([]);
  const [openChannelId, setOpenChannelId] = useState<string | null>(null);

  // Selector de plataforma cuando se hace clic en "+ Nueva Conexión"
  const [showPlatformPicker, setShowPlatformPicker] = useState(false);
  const [manageBrokerId, setManageBrokerId] = useState<string | null>(null);

  // Estado del conector nativo de MetaTrader 5
  const [mt5Bridge, setMt5Bridge] = useState<{
    enabled: boolean;
    connected: boolean;
    pushPort: number;
    pullPort: number;
    host: string;
    message: string;
  } | null>(null);
  const [checkingMt5, setCheckingMt5] = useState(false);

  // Configuración de TradingView Webhook
  const [tvConfig, setTvConfig] = useState<{
    token: string;
    webhookUrl: string;
    examples: { binance: Record<string, unknown>; mt5: Record<string, unknown> };
  } | null>(null);
  const [tvLoading, setTvLoading] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    const current = getUser();
    if (!current?.id) {
      setLoading(false);
      toast.error("Sesión no encontrada. Vuelve a iniciar sesión.");
      return;
    }
    setLoading(true);
    const [accountsRes, brokersRes, strategiesRes, integrationsRes] = await Promise.all([
      api.brokerAccounts.list(),
      api.engine.brokers(),
      api.strategies.list().catch(() => ({ success: false, data: [] as StrategyRecord[] })),
      api.integrations.list().catch(() => ({ success: false, data: [] as IntegrationPublicView[] })),
    ]);
    if (accountsRes.success && accountsRes.data) {
      setAccounts(accountsRes.data);
    } else {
      toast.error(accountsRes.error || "No se pudieron cargar las cuentas");
    }
    if (brokersRes.success && Array.isArray(brokersRes.data)) {
      setStatuses(brokersRes.data);
    } else {
      setStatuses([
        { id: "binance", label: "Binance", connected: true, enabled: true },
        { id: "bybit", label: "Bybit", connected: true, enabled: true },
        { id: "mt5", label: "MetaTrader 5", connected: true, enabled: true },
      ]);
    }
    if (strategiesRes.success && Array.isArray(strategiesRes.data)) {
      setStrategies(strategiesRes.data);
    }
    if (integrationsRes.success && Array.isArray(integrationsRes.data)) {
      setIntegrations(integrationsRes.data);
    }
    setLoading(false);
  }, []);

  const checkMt5Status = useCallback(async (notify = false) => {
    setCheckingMt5(true);
    const res = await api.engine.mt5Status();
    if (res.success && res.data) {
      setMt5Bridge(res.data);
      if (notify) {
        if (res.data.connected) {
          toast.success("¡MetaTrader 5 conectado y sincronizado!");
        } else {
          toast.info(res.data.message || "Conector nativo MT5 listo en tu PC.");
        }
      }
    }
    setCheckingMt5(false);
  }, []);

  const loadTvConfig = useCallback(async () => {
    setTvLoading(true);
    const res = await api.tradingview.getConfig();
    if (res.success && res.data) {
      setTvConfig(res.data);
    }
    setTvLoading(false);
  }, []);

  const loadMarketStatuses = useCallback(async () => {
    setLoadingMarketStatuses(true);
    try {
      const rows = await fetchMarketStatus();
      setMarketStatuses(rows);
    } catch {
      /* fallback to default catalog */
    } finally {
      setLoadingMarketStatuses(false);
    }
  }, []);

  useEffect(() => {
    void load();
    void checkMt5Status(false);
    void loadTvConfig();
    void loadMarketStatuses();
  }, [load, checkMt5Status, loadTvConfig, loadMarketStatuses]);

  function closeForm() {
    setShowForm(false);
    setForm(emptyForm);
    setShowPassword(false);
    setShowApiSecret(false);
    setMt5ManualCreds(false);
  }

  function openForm(brokerId: string) {
    setShowPlatformPicker(false);

    if (brokerId === "tradingview") {
      setShowTvModal(true);
      return;
    }

    setForm({
      ...emptyForm,
      brokerId,
      executionMode: "live",
      accountType: brokerId === "mt5" ? "live" : "spot",
      accountName:
        brokerId === "mt5"
          ? "Mi Cuenta MT5"
          : brokerId === "binance"
            ? "Binance Spot"
            : "Bybit Spot",
    });
    setShowForm(true);
  }

  function handleSelectPlatformToConnect(brokerId: string) {
    openForm(brokerId);
  }

  async function handleTest(accountId: number) {
    const current = getUser();
    if (!current) return;
    setTestingId(accountId);
    const res = await api.brokerAccounts.test(current.id, accountId);
    if (res.success && res.data) {
      setAccounts((prev) => prev.map((a) => (a.id === accountId ? res.data!.account : a)));
      toast.success(res.data.message || "Conexión verificada exitosamente");
      void checkMt5Status(false);
    } else {
      toast.error(res.error || "No se pudo verificar la conexión");
    }
    setTestingId(null);
  }

  async function handlePrimary(accountId: number) {
    const current = getUser();
    if (!current) return;
    const res = await api.brokerAccounts.setPrimary(current.id, accountId);
    if (res.success) {
      toast.success("Cuenta marcada como principal");
      void load();
    } else {
      toast.error(res.error || "No se pudo marcar como principal");
    }
  }

  async function handleDelete(accountId: number) {
    const current = getUser();
    if (!current) return;
    const ok = await confirmAction({
      title: "Desvincular cuenta",
      message: "¿Desvincular esta cuenta? Se eliminará de tus conexiones.",
      confirmLabel: "Desvincular",
      cancelLabel: "Cancelar",
      tone: "danger",
    });
    if (!ok) return;
    const res = await api.brokerAccounts.delete(current.id, accountId);
    if (res.success) {
      toast.success("Cuenta desvinculada");
      void load();
    } else {
      toast.error(res.error || "No se pudo eliminar la cuenta");
    }
  }

  async function handleQuickLinkMt5() {
    const current = getUser();
    if (!current) return;
    setQuickLinkingMt5(true);
    const res = await api.brokerAccounts.create({
      userId: current.id,
      brokerId: "mt5",
      accountName: "MetaTrader 5 (PC)",
      accountType: "live",
      environment: "mainnet",
      isPrimary: accounts.filter((a) => a.brokerId === "mt5").length === 0,
      meta: {
        executionMode: "live",
        connectionMode: "local_terminal",
      },
      credentials: {},
    });
    if (res.success && res.data) {
      if (res.data.status === "connected") {
        const meta = (res.data.meta || {}) as Record<string, unknown>;
        const bal = meta.balance != null ? ` · Saldo: $${Number(meta.balance).toLocaleString()}` : "";
        if (meta.tradeAllowed === false) {
          toast.info(`MT5 conectado${bal}. Activa el botón "Algo Trading" en verde dentro de MT5.`);
        } else {
          toast.success(`¡MetaTrader 5 enlazado${bal}!`);
        }
      } else {
        toast.error(res.data.lastError || "Abre MetaTrader 5 con tu sesión iniciada e intenta de nuevo.");
      }
      await load();
      await checkMt5Status(false);
    } else {
      toast.error(res.error || "No se pudo enlazar MetaTrader 5");
    }
    setQuickLinkingMt5(false);
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    const current = getUser();
    if (!current) return;

    if (form.brokerId !== "mt5" && (!form.apiKey.trim() || !form.apiSecret.trim())) {
      toast.error(`Ingresa tu API Key y API Secret de ${form.brokerId.toUpperCase()}.`);
      return;
    }

    if (form.brokerId === "mt5" && mt5ManualCreds) {
      if (!form.mtLogin.trim() || !form.mtPassword.trim() || !form.mtServer.trim()) {
        toast.error("Ingresa tu Login, Contraseña y Servidor de MetaTrader 5.");
        return;
      }
    }

    setSaving(true);
    const useMt5Manual = form.brokerId === "mt5" && mt5ManualCreds;
    const res = await api.brokerAccounts.create({
      userId: current.id,
      brokerId: form.brokerId,
      accountName:
        form.accountName.trim() ||
        (form.brokerId === "mt5" ? "MetaTrader 5 (PC)" : `${form.brokerId.toUpperCase()} Spot`),
      accountType: form.brokerId === "mt5" ? "live" : form.accountType,
      environment: "mainnet",
      externalRef: useMt5Manual && form.mtLogin ? form.mtLogin.trim() : undefined,
      isPrimary: form.isPrimary || accounts.filter((a) => a.brokerId === form.brokerId).length === 0,
      meta: {
        executionMode: "live",
        ...(form.brokerId === "mt5"
          ? {
              connectionMode: useMt5Manual ? "native_credentials" : "local_terminal",
              ...(useMt5Manual && form.mtServer ? { server: form.mtServer.trim() } : {}),
            }
          : {}),
      },
      credentials:
        form.brokerId === "mt5"
          ? useMt5Manual
            ? { apiSecret: form.mtPassword.trim() }
            : {}
          : {
              apiKey: form.apiKey.trim() || undefined,
              apiSecret: form.apiSecret.trim() || undefined,
            },
    });

    if (res.success && res.data) {
      closeForm();
      if (res.data.status === "connected") {
        toast.success("¡Cuenta conectada y verificada con éxito!");
      } else {
        toast.error(
          res.data.lastError ||
            "Cuenta guardada, pero no se pudo conectar todavía. Verifica tus credenciales o abre MetaTrader 5."
        );
      }
      void load();
      void checkMt5Status(false);
    } else {
      toast.error(res.error || "Error al conectar la cuenta");
    }
    setSaving(false);
  }

  async function copyToClipboard(text: string, keyName: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(keyName);
      toast.success("Copiado al portapapeles");
      setTimeout(() => setCopiedKey(null), 2500);
    } catch {
      toast.error("No se pudo copiar");
    }
  }

  async function handleRegenerateToken() {
    const ok = await confirmAction({
      title: "Regenerar token",
      message: "¿Regenerar tu token de TradingView? Deberás actualizar la URL en tus alertas creadas.",
      confirmLabel: "Regenerar",
      cancelLabel: "Cancelar",
      tone: "default",
    });
    if (!ok) return;
    const res = await api.tradingview.regenerate();
    if (res.success && res.data) {
      setTvConfig((prev) => prev ? { ...prev, token: res.data!.token, webhookUrl: res.data!.webhookUrl } : null);
      toast.success("Nuevo token generado exitosamente");
    } else {
      toast.error(res.error || "Error al regenerar token");
    }
  }

  // Cuentas agrupadas por broker para fácil lookup
  const accountsByBroker = useMemo(() => {
    const map = new Map<string, BrokerAccountPublic[]>();
    for (const b of SERVICES) {
      map.set(b.id, accounts.filter((a) => a.brokerId === b.id));
    }
    return map;
  }, [accounts]);

  // Servicio activo para el modal flotante
  const activeModalService = useMemo(() => {
    return SERVICES.find((s) => s.id === form.brokerId) || SERVICES[0];
  }, [form.brokerId]);

  const connectedServicesCount = useMemo(() => {
    return SERVICES.filter(
      (srv) =>
        srv.id !== "tradingview" &&
        (accountsByBroker.get(srv.id) || []).some((a) => a.status === "connected")
    ).length;
  }, [accountsByBroker]);

  const activeCryptoMarketsCount = useMemo(() => {
    if (marketStatuses.length === 0) return CRYPTO_MARKETS.length;
    return marketStatuses.filter((s) => s.trading).length;
  }, [marketStatuses]);

  const hasMt5Connected = useMemo(
    () => accounts.some((a) => a.brokerId === "mt5" && a.status === "connected"),
    [accounts]
  );

  const totalConnectedMarketsCount = useMemo(() => {
    const mt5Count = hasMt5Connected
      ? FOREX_MARKETS.length + COMMODITY_MARKETS.length + INDEX_MARKETS.length
      : 0;
    return activeCryptoMarketsCount + mt5Count;
  }, [activeCryptoMarketsCount, hasMt5Connected]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const matchesServiceQuery = useCallback(
    (name: string, category: string, method: string, extra = "") => {
      if (!normalizedQuery) return true;
      return `${name} ${category} ${method} ${extra}`.toLowerCase().includes(normalizedQuery);
    },
    [normalizedQuery]
  );

  const brokerServices = useMemo(() => {
    return SERVICES.filter((srv) =>
      matchesServiceQuery(srv.name, srv.category, srv.connectionMethod, srv.marketsSummary)
    );
  }, [matchesServiceQuery]);

  const filteredFutureServices = useMemo(() => {
    return FUTURE_SERVICES.filter((srv) =>
      matchesServiceQuery(srv.name, srv.category, srv.connectionMethod)
    );
  }, [matchesServiceQuery]);

  const filteredAccounts = useMemo(() => {
    if (!normalizedQuery) return accounts;
    return accounts.filter((acc) => {
      const srv = SERVICES.find((s) => s.id === acc.brokerId);
      const metaObj = (acc.meta || {}) as Record<string, unknown>;
      const haystack = `${acc.accountName} ${acc.brokerId} ${srv?.name || ""} ${acc.externalRef || ""} ${String(metaObj.server || "")}`;
      return haystack.toLowerCase().includes(normalizedQuery);
    });
  }, [accounts, normalizedQuery]);

  const activeBotStrategies = useMemo(() => {
    const activeOnly = strategies.filter((s) => s.isActive);
    if (!normalizedQuery) return activeOnly;
    return activeOnly.filter((s) => {
      const cfg = (s.config || {}) as unknown as Record<string, unknown>;
      const haystack = `${s.name} ${s.description || ""} ${String(cfg.symbol || "")} ${String(cfg.broker || "")}`;
      return haystack.toLowerCase().includes(normalizedQuery);
    });
  }, [strategies, normalizedQuery]);

  const connectedAccounts = useMemo(
    () => filteredAccounts.filter((a) => a.status === "connected"),
    [filteredAccounts]
  );

  const botActiveCount = useMemo(
    () =>
      strategies.filter((s) => s.isActive).length +
      accounts.filter((a) => a.status === "connected").length,
    [strategies, accounts]
  );

  const connectedChannelsCount = useMemo(
    () => integrations.filter((i) => i.status.ready).length,
    [integrations]
  );

  return (
    <div className="space-y-6">
      {/* Buscador + Filtros */}
      <div className="space-y-3 border-b border-white/10 pb-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <svg
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar mercado, broker, canal o estrategia..."
              className="w-full rounded-xl border border-white/10 bg-white/[0.03] py-2 pl-9 pr-8 text-xs text-white placeholder:text-zinc-500 outline-none transition focus:border-gold/50 focus:bg-white/[0.05]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white"
                aria-label="Limpiar búsqueda"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowPlatformPicker(true)}
            className="rounded-xl bg-gold px-3.5 py-2 text-xs font-bold text-black transition hover:bg-gold-light"
          >
            + Nueva conexión
          </button>
        </div>

        {/* PESTAÑAS */}
        <div className="flex flex-wrap items-center gap-6 border-t border-white/[0.06] pt-3">
          {(
            [
              { id: "markets", label: "Mercados activos", count: totalConnectedMarketsCount },
              { id: "brokers", label: "Brokers", count: connectedServicesCount },
              { id: "channels", label: "Canales y Comunidades", count: connectedChannelsCount },
              { id: "bot", label: "Activas con el bot", count: botActiveCount },
            ] as Array<{ id: ConnectionsTab; label: string; count: number }>
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex items-center gap-2 pb-1.5 text-xs font-semibold transition ${
                  active ? "text-gold" : "text-zinc-400 hover:text-white"
                }`}
              >
                <span>{tab.label}</span>
                <span className={`font-mono text-[11px] ${active ? "text-gold/80" : "text-zinc-600"}`}>
                  {tab.count}
                </span>
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-gold" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 1. MERCADOS ACTIVOS */}
      {activeTab === "markets" && (
        <ConnectedMarketsList
          accounts={accounts}
          marketStatuses={marketStatuses}
          loadingStatuses={loadingMarketStatuses}
          searchQuery={searchQuery}
          onConnectBroker={(brokerId) => openForm(brokerId)}
        />
      )}

      {/* 2. BROKERS */}
      {activeTab === "brokers" && (
        <div className="space-y-8">
          <section className="space-y-3">
            {brokerServices.length === 0 ? (
              <p className="py-4 text-xs text-zinc-500">
                Sin brokers que coincidan con “{searchQuery.trim()}”.
              </p>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {brokerServices.map((srv) => {
                  const brokerList = accountsByBroker.get(srv.id) || [];
                  const connectedAcc =
                    brokerList.find((a) => a.isPrimary && a.status === "connected") ||
                    brokerList.find((a) => a.status === "connected");
                  const hasAccountRecord = brokerList.length > 0;
                  const isTradingView = srv.id === "tradingview";
                  const tvReady = isTradingView && Boolean(tvConfig?.webhookUrl);
                  const isConnected = !isTradingView && Boolean(connectedAcc);
                  const isPendingOrError = !isTradingView && hasAccountRecord && !isConnected;
                  const primaryAcc = connectedAcc || brokerList[0];

                  return (
                    <div
                      key={srv.id}
                      className={`group relative flex flex-col justify-between overflow-hidden rounded-[22px] border p-5 backdrop-blur-2xl transition-all duration-200 hover:-translate-y-0.5 ${
                        isConnected
                          ? "border-emerald-500/30 bg-[#0a0a0a]/90 shadow-[0_12px_36px_rgba(0,0,0,0.65)] hover:bg-[#0d0d0d]"
                          : isPendingOrError
                            ? "border-amber-500/30 bg-[#0a0a0a]/90 hover:bg-[#0d0d0d]"
                            : "border-white/[0.08] bg-[#0a0a0a]/80 hover:border-white/15 hover:bg-[#0d0d0d]"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-8 top-0 h-px opacity-75 transition-opacity group-hover:opacity-100"
                        style={{
                          background: `linear-gradient(90deg, transparent, ${
                            isConnected ? "#10b98188" : `${srv.accentColor}66`
                          }, transparent)`,
                        }}
                      />
                      <div>
                        <div className="mb-3.5 flex items-center justify-between gap-2">
                          <div
                            className={`flex h-11 w-11 items-center justify-center rounded-2xl border shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-transform duration-200 group-hover:scale-105 ${srv.badgeBg} ${srv.badgeBorder}`}
                            style={{
                              color: srv.accentColor,
                              boxShadow: `inset 0 1px 0 rgba(255,255,255,0.08), 0 0 20px ${srv.accentColor}1c`,
                            }}
                          >
                            <PlatformLogo id={srv.id} className="h-5 w-5" />
                          </div>

                          {isTradingView ? (
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                                tvReady
                                  ? "bg-gold/12 text-gold"
                                  : "bg-white/[0.05] text-zinc-400"
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  tvReady ? "bg-gold" : "bg-zinc-600"
                                }`}
                              />
                              {tvReady ? "Webhook listo" : "Sin configurar"}
                            </span>
                          ) : isConnected ? (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-400">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                              Conectada
                            </span>
                          ) : isPendingOrError ? (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-amber-400">
                              <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                              Requiere revisión
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.05] px-2.5 py-0.5 text-[11px] font-medium text-zinc-400">
                              <span className="h-1.5 w-1.5 rounded-full bg-zinc-600" />
                              Sin conectar
                            </span>
                          )}
                        </div>

                        <h3 className="text-sm font-bold text-white">{srv.name}</h3>
                        <p className="mt-0.5 text-[11px] text-zinc-500">
                          {isConnected
                            ? (() => {
                                const m = (primaryAcc?.meta || {}) as Record<string, unknown>;
                                if (srv.id === "mt5" && m.balance != null) {
                                  const modeTag = primaryAcc?.environment === "testnet" ? "DEMO" : "REAL";
                                  return `${modeTag} #${primaryAcc?.externalRef || ""} · $${Number(m.balance).toLocaleString()} ${String(m.currency || "USD")}`;
                                }
                                return primaryAcc?.accountName || primaryAcc?.externalRef || srv.category;
                              })()
                            : isPendingOrError
                              ? primaryAcc?.lastError || "Guardada, sin enlace activo"
                              : srv.category}
                        </p>
                        {isConnected &&
                          srv.id === "mt5" &&
                          (primaryAcc?.meta as Record<string, unknown> | undefined)?.tradeAllowed === false && (
                            <p className="mt-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[10px] text-amber-300">
                              Activa &ldquo;Algo Trading&rdquo; en verde en tu app MT5 para abrir órdenes.
                            </p>
                          )}
                      </div>

                      <div className="mt-4">
                        {isTradingView ? (
                          <button
                            type="button"
                            onClick={() => setShowTvModal(true)}
                            className="w-full rounded-xl border border-white/12 bg-white/[0.04] py-2 text-xs font-semibold text-white transition hover:border-white/25 hover:bg-white/[0.08]"
                          >
                            Ver webhook
                          </button>
                        ) : isConnected ? (
                          <button
                            type="button"
                            onClick={() => setManageBrokerId(srv.id)}
                            className="w-full rounded-xl border border-white/12 bg-white/[0.04] py-2 text-xs font-semibold text-zinc-200 transition hover:border-white/25 hover:text-white"
                          >
                            Ver / Configurar
                          </button>
                        ) : isPendingOrError ? (
                          <button
                            type="button"
                            onClick={() => primaryAcc && void handleTest(primaryAcc.id)}
                            disabled={!primaryAcc || testingId === primaryAcc.id}
                            className="w-full rounded-xl border border-amber-500/35 bg-amber-500/10 py-2 text-xs font-semibold text-amber-300 transition hover:bg-amber-500/20 disabled:opacity-40"
                          >
                            {primaryAcc && testingId === primaryAcc.id ? "Verificando..." : "Reintentar conexión"}
                          </button>
                        ) : srv.id === "mt5" ? (
                          <div className="flex flex-col gap-1.5">
                            <button
                              type="button"
                              disabled={quickLinkingMt5}
                              onClick={() => void handleQuickLinkMt5()}
                              className="w-full rounded-xl bg-emerald-500/20 border border-emerald-400/40 py-2 text-xs font-bold text-emerald-300 transition hover:bg-emerald-500/30 disabled:opacity-50"
                            >
                              {quickLinkingMt5 ? "Enlazando MT5..." : "Enlazar MT5 abierto (1 clic)"}
                            </button>
                            <button
                              type="button"
                              onClick={() => openForm(srv.id)}
                              className="w-full rounded-lg py-1 text-[10px] font-medium text-zinc-500 transition hover:text-zinc-200"
                            >
                              o ingresar login manual
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openForm(srv.id)}
                            className="w-full rounded-xl bg-white/10 py-2 text-xs font-bold text-white transition hover:bg-white/20"
                          >
                            Conectar
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Canales de señales y comunidades (Discord, WhatsApp, X, Telegram...) */}
          <SignalChannelsPanel
            integrations={integrations}
            loading={loading}
            searchQuery={searchQuery}
            onRefresh={load}
            compactHeader
            showUpcoming
            externalProviderId={openChannelId}
            onExternalProviderHandled={() => setOpenChannelId(null)}
          />

          {filteredFutureServices.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
                Próximas integraciones
              </h3>
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {filteredFutureServices.map((srv) => (
                  <div
                    key={srv.id}
                    className="flex items-center justify-between gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.015] px-3 py-2.5 opacity-80 transition hover:border-white/12 hover:opacity-100"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] ${srv.badgeBg} ${srv.badgeBorder}`}
                        style={{ color: srv.accentColor }}
                      >
                        <PlatformLogo id={srv.id} className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <h4 className="truncate text-xs font-semibold text-zinc-200">{srv.name}</h4>
                        <p className="truncate text-[10px] text-zinc-500">{srv.category}</p>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full border border-gold/20 bg-gold/[0.06] px-2 py-0.5 text-[9px] font-semibold text-gold/80">
                      Pronto
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Cuentas vinculadas */}
          {loading ? (
            <p className="text-xs text-zinc-500">Consultando cuentas...</p>
          ) : filteredAccounts.length > 0 ? (
            <section className="space-y-2.5">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Cuentas vinculadas ({filteredAccounts.length})
              </h3>

              <div className="divide-y divide-white/[0.07] border-t border-white/[0.07]">
                {filteredAccounts.map((acc) => {
                  const isMt5 = acc.brokerId === "mt5";
                  const metaObj = (acc.meta || {}) as Record<string, any>;
                  const srv = SERVICES.find((s) => s.id === acc.brokerId);

                  return (
                    <div
                      key={`broker-acc-${acc.id}`}
                      className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center"
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                            srv?.badgeBg || "bg-white/[0.05]"
                          } ${srv?.badgeBorder || "border-white/10"}`}
                          style={{ color: srv?.accentColor || "#e4e4e7" }}
                        >
                          <PlatformLogo id={acc.brokerId} className="h-4 w-4" />
                          <span
                            className={`absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#080808] ${
                              acc.status === "connected" ? "bg-emerald-400" : "bg-zinc-600"
                            }`}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-white">{acc.accountName}</span>
                            <span className="text-[11px] text-zinc-500">{srv?.name || acc.brokerId}</span>
                            {acc.isPrimary && (
                              <span className="rounded-full bg-gold/15 px-2 py-0.5 text-[10px] font-bold text-gold">
                                Principal
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-3 text-[11px] text-zinc-500">
                            {acc.externalRef && <span className="font-mono">Login: {acc.externalRef}</span>}
                            {isMt5 && metaObj.server && <span>{metaObj.server}</span>}
                            {metaObj.balance != null && (
                              <span className="font-mono font-semibold text-emerald-400">
                                ${metaObj.balance} {metaObj.currency || "USD"}
                              </span>
                            )}
                            {acc.lastError && <span className="text-red-400">{acc.lastError}</span>}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleTest(acc.id)}
                          disabled={testingId === acc.id}
                          className="rounded-lg border border-white/10 px-2.5 py-1 text-xs text-zinc-300 transition hover:border-white/25 hover:text-white disabled:opacity-40"
                        >
                          {testingId === acc.id ? "Probando..." : "Probar"}
                        </button>
                        {!acc.isPrimary && (
                          <button
                            type="button"
                            onClick={() => void handlePrimary(acc.id)}
                            className="px-2 py-1 text-xs text-zinc-400 transition hover:text-white"
                          >
                            Principal
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDelete(acc.id)}
                          className="px-2 py-1 text-xs text-zinc-500 transition hover:text-red-400"
                        >
                          Desvincular
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ) : null}
        </div>
      )}

      {/* 2B. CANALES Y COMUNIDADES (SEÑALES Y ALERTAS) */}
      {activeTab === "channels" && (
        <SignalChannelsPanel
          integrations={integrations}
          loading={loading}
          searchQuery={searchQuery}
          onRefresh={load}
          showUpcoming
          externalProviderId={openChannelId}
          onExternalProviderHandled={() => setOpenChannelId(null)}
        />
      )}

      {/* 3. ACTIVAS CON EL BOT */}
      {activeTab === "bot" && (
        <div className="space-y-6">
          {/* Cuentas conectadas listas para el bot */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Cuentas conectadas al bot ({connectedAccounts.length})
              </h2>
              <button
                type="button"
                onClick={() => setActiveTab("brokers")}
                className="text-xs font-semibold text-gold hover:underline"
              >
                Gestionar brokers
              </button>
            </div>

            {connectedAccounts.length === 0 ? (
              <p className="border-t border-white/[0.07] py-6 text-xs text-zinc-500">
                No tienes cuentas conectadas todavía. Conecta un broker en la pestaña Brokers para activarlo con el bot.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.07] border-t border-white/[0.07]">
                {connectedAccounts.map((acc) => {
                  const srv = SERVICES.find((s) => s.id === acc.brokerId);
                  return (
                    <div
                      key={`bot-acc-${acc.id}`}
                      className="flex items-center justify-between gap-3 py-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${
                            srv?.badgeBg || "bg-white/[0.05]"
                          } ${srv?.badgeBorder || "border-white/10"}`}
                          style={{ color: srv?.accentColor || "#e4e4e7" }}
                        >
                          <PlatformLogo id={acc.brokerId} className="h-4 w-4" />
                          <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full border border-[#080808] bg-emerald-400" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-white truncate">{acc.accountName}</span>
                            <span className="text-[11px] text-zinc-500">{srv?.name || acc.brokerId}</span>
                            {acc.isPrimary && (
                              <span className="rounded-full bg-gold/15 px-2 py-0.5 text-[10px] font-bold text-gold">
                                Principal
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <span className="text-[11px] font-semibold text-emerald-400">Activa</span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Estrategias activas en el bot */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Estrategias activas ({activeBotStrategies.length})
              </h2>
              <Link
                href="/estrategias"
                className="text-xs font-semibold text-gold hover:underline"
              >
                Ir a Estrategias
              </Link>
            </div>

            {activeBotStrategies.length === 0 ? (
              <p className="border-t border-white/[0.07] py-6 text-xs text-zinc-500">
                No hay estrategias encendidas en el bot en este momento.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.07] border-t border-white/[0.07]">
                {activeBotStrategies.map((st) => {
                  const cfg = (st.config || {}) as unknown as Record<string, unknown>;
                  const brokerKey = String(cfg.broker || "binance").toLowerCase();
                  const stSrv = SERVICES.find((s) => s.id === brokerKey);
                  return (
                    <div
                      key={`bot-st-${st.id}`}
                      className="flex items-center justify-between gap-3 py-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${
                            stSrv?.badgeBg || "bg-white/[0.05]"
                          } ${stSrv?.badgeBorder || "border-white/10"}`}
                          style={{ color: stSrv?.accentColor || "#e4e4e7" }}
                        >
                          <PlatformLogo id={brokerKey} className="h-4 w-4" />
                          <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full border border-[#080808] bg-emerald-400" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white truncate">{st.name}</div>
                          <div className="text-[11px] text-zinc-500 font-mono">
                            {String(cfg.symbol || "—")} · {String(cfg.broker || "binance").toUpperCase()}
                          </div>
                        </div>
                      </div>
                      <span className="text-[11px] font-semibold text-emerald-400">En ejecución</span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Modal TradingView Webhooks (bajo demanda) */}
      <FloatingModal
        open={showTvModal}
        onClose={() => setShowTvModal(false)}
        title="TradingView Webhooks"
        subtitle="URL y token para conectar tus alertas automáticas"
      >
        {tvLoading || !tvConfig ? (
          <p className="text-xs text-zinc-500">Cargando credenciales...</p>
        ) : (
          <div className="space-y-4">
            {/localhost|127\.0\.0\.1/i.test(tvConfig.webhookUrl) && (
              <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.06] px-3 py-2.5 text-[11px] leading-relaxed text-amber-200/90">
                Modo local detectado (<span className="font-mono">localhost</span>): TradingView solo puede enviar alertas a una URL pública con HTTPS. Cuando publiques el backend o uses un túnel HTTPS, pega esa URL en tu alerta de TradingView.
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-zinc-400">Webhook URL</label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={tvConfig.webhookUrl}
                  className="flex-1 rounded-lg border border-white/10 bg-black/60 px-3 py-2 text-xs font-mono text-zinc-200 outline-none select-all"
                />
                <button
                  type="button"
                  onClick={() => void copyToClipboard(tvConfig.webhookUrl, "webhookUrl")}
                  className="rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold text-white transition hover:bg-white/20"
                >
                  {copiedKey === "webhookUrl" ? "Copiado" : "Copiar"}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-zinc-400">Token secreto</label>
                <button
                  type="button"
                  onClick={() => void handleRegenerateToken()}
                  className="text-[11px] font-semibold text-gold hover:underline"
                >
                  Regenerar
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="password"
                  readOnly
                  value={tvConfig.token}
                  className="flex-1 rounded-lg border border-white/10 bg-black/60 px-3 py-2 text-xs font-mono text-zinc-200 outline-none select-all"
                />
                <button
                  type="button"
                  onClick={() => void copyToClipboard(tvConfig.token, "token")}
                  className="rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold text-white transition hover:bg-white/20"
                >
                  {copiedKey === "token" ? "Copiado" : "Copiar"}
                </button>
              </div>
            </div>

            <div className="border-t border-white/10 pt-3">
              <button
                type="button"
                onClick={() => setShowTemplateAccordion((prev) => !prev)}
                className="flex w-full items-center justify-between text-xs font-semibold text-zinc-300 hover:text-white"
              >
                <span>Plantillas JSON</span>
                <span className="text-zinc-500">{showTemplateAccordion ? "Ocultar" : "Ver"}</span>
              </button>

              {showTemplateAccordion && (
                <div className="mt-3 space-y-3">
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-zinc-300">Binance</span>
                      <button
                        type="button"
                        onClick={() =>
                          void copyToClipboard(JSON.stringify(tvConfig.examples.binance, null, 2), "binanceJson")
                        }
                        className="text-[11px] font-semibold text-gold hover:underline"
                      >
                        {copiedKey === "binanceJson" ? "Copiado" : "Copiar"}
                      </button>
                    </div>
                    <pre className="overflow-x-auto rounded-lg bg-black/70 p-2.5 text-[10px] font-mono text-zinc-300">
                      {JSON.stringify(tvConfig.examples.binance, null, 2)}
                    </pre>
                  </div>
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-zinc-300">MetaTrader 5</span>
                      <button
                        type="button"
                        onClick={() =>
                          void copyToClipboard(JSON.stringify(tvConfig.examples.mt5, null, 2), "mt5Json")
                        }
                        className="text-[11px] font-semibold text-gold hover:underline"
                      >
                        {copiedKey === "mt5Json" ? "Copiado" : "Copiar"}
                      </button>
                    </div>
                    <pre className="overflow-x-auto rounded-lg bg-black/70 p-2.5 text-[10px] font-mono text-zinc-300">
                      {JSON.stringify(tvConfig.examples.mt5, null, 2)}
                    </pre>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </FloatingModal>

      {/* 5. MODAL SELECCIONADOR DE PLATAFORMA (Solo si se hace clic en "+ Nueva Conexión") */}
      <FloatingModal
        open={Boolean(manageBrokerId)}
        onClose={() => setManageBrokerId(null)}
        title={`Cuentas de ${SERVICES.find((s) => s.id === manageBrokerId)?.name || manageBrokerId || ""}`}
        subtitle="Verifica el saldo, comprueba permisos o desvincula una cuenta conectada"
      >
        {manageBrokerId && (() => {
          const list = accountsByBroker.get(manageBrokerId) || [];
          return (
            <div className="space-y-4">
              {list.length === 0 ? (
                <p className="text-xs text-zinc-400">No hay cuentas vinculadas todavía.</p>
              ) : (
                <div className="space-y-3">
                  {list.map((acc) => {
                    const m = (acc.meta || {}) as Record<string, unknown>;
                    const isMt5 = acc.brokerId === "mt5";
                    const algoOff = isMt5 && m.tradeAllowed === false;
                    const modeTag = acc.environment === "testnet" ? "DEMO" : "REAL";
                    return (
                      <div
                        key={`mgr-${acc.id}`}
                        className="rounded-2xl border border-white/10 bg-black/50 p-4 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-bold text-white">{acc.accountName}</span>
                              <span
                                className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold ${
                                  acc.environment === "testnet"
                                    ? "bg-sky-500/15 text-sky-300"
                                    : "bg-emerald-500/15 text-emerald-300"
                                }`}
                              >
                                {modeTag}
                              </span>
                            </div>
                            <div className="mt-0.5 font-mono text-[11px] text-zinc-400">
                              {acc.externalRef ? `#${acc.externalRef}` : "Sin ID"}
                              {m.server ? ` · ${String(m.server)}` : ""}
                            </div>
                          </div>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                              acc.status === "connected"
                                ? "bg-emerald-500/15 text-emerald-400"
                                : "bg-amber-500/15 text-amber-300"
                            }`}
                          >
                            {acc.status === "connected" ? "Conectada" : "Revisar"}
                          </span>
                        </div>

                        {isMt5 && m.balance != null && (
                          <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] p-2.5 font-mono text-xs">
                            <div>
                              <div className="text-[9px] uppercase text-zinc-500">Balance</div>
                              <div className="font-bold text-white">
                                ${Number(m.balance).toLocaleString()} {String(m.currency || "USD")}
                              </div>
                            </div>
                            <div>
                              <div className="text-[9px] uppercase text-zinc-500">Algo Trading MT5</div>
                              <div className={algoOff ? "font-bold text-amber-300" : "font-bold text-emerald-400"}>
                                {algoOff ? "Apagado (Rojo)" : "Activo (Verde)"}
                              </div>
                            </div>
                          </div>
                        )}

                        {algoOff && (
                          <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] leading-relaxed text-amber-200">
                            En la barra superior de MetaTrader 5, haz clic en el botón <strong>Algo Trading</strong> hasta verlo en <strong>verde</strong>, y luego pulsa <strong>Actualizar estado</strong> aquí abajo.
                          </p>
                        )}

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={testingId === acc.id}
                            onClick={() => void handleTest(acc.id)}
                            className="flex-1 rounded-xl bg-gold/20 border border-gold/40 py-2 text-xs font-bold text-gold transition hover:bg-gold/30 disabled:opacity-40"
                          >
                            {testingId === acc.id ? "Verificando..." : "Actualizar estado y saldo"}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              void handleDelete(acc.id).then(() => {
                                if (list.length <= 1) setManageBrokerId(null);
                              });
                            }}
                            className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-300 transition hover:bg-red-500/20"
                          >
                            Desvincular
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex items-center justify-between border-t border-white/10 pt-3">
                <button
                  type="button"
                  onClick={() => {
                    const target = manageBrokerId;
                    setManageBrokerId(null);
                    openForm(target);
                  }}
                  className="text-xs font-semibold text-zinc-400 transition hover:text-gold"
                >
                  + Conectar otra cuenta de este broker
                </button>
                <button
                  type="button"
                  onClick={() => setManageBrokerId(null)}
                  className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-1.5 text-xs font-semibold text-white hover:bg-white/[0.1]"
                >
                  Cerrar
                </button>
              </div>
            </div>
          );
        })()}
      </FloatingModal>

      <FloatingModal
        open={showPlatformPicker}
        onClose={() => setShowPlatformPicker(false)}
        title="Nueva conexión"
        subtitle="Elige un broker de ejecución o un canal para recibir señales y alertas"
      >
        <div className="space-y-5">
          <div className="space-y-2.5">
            <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
              Brokers de ejecución
            </div>
            {SERVICES.filter((s) => s.id !== "tradingview").map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => handleSelectPlatformToConnect(s.id)}
                className="w-full flex items-center justify-between p-3.5 rounded-xl border border-zinc-800 bg-zinc-900/60 hover:border-gold/60 hover:bg-zinc-900 transition text-left group"
              >
                <div className="flex items-center gap-3.5">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl border shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] ${s.badgeBg} ${s.badgeBorder}`}
                    style={{ color: s.accentColor }}
                  >
                    <PlatformLogo id={s.id} className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="font-bold text-white text-sm group-hover:text-gold transition">{s.name}</div>
                    <div className="text-xs text-zinc-400">{s.category}</div>
                  </div>
                </div>
                <span className="text-xs font-semibold text-gold">Conectar →</span>
              </button>
            ))}
          </div>

          <div className="space-y-2.5 border-t border-white/10 pt-4">
            <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
              Canales de señales y comunidades
            </div>
            {[
              {
                id: "discord",
                name: "Discord",
                desc: "Webhooks para servidores y comunidades VIP",
                iconText: "DC",
                accentColor: "#6366f1",
                badgeBg: "bg-indigo-500/12",
                badgeBorder: "border-indigo-500/30",
              },
              {
                id: "whatsapp",
                name: "WhatsApp",
                desc: "Alertas directas vía Meta Cloud API o Webhook",
                iconText: "WA",
                accentColor: "#10b981",
                badgeBg: "bg-emerald-500/12",
                badgeBorder: "border-emerald-500/30",
              },
              {
                id: "twitter",
                name: "X (Twitter)",
                desc: "Publicación automática de señales y cierres",
                iconText: "X",
                accentColor: "#e4e4e7",
                badgeBg: "bg-white/[0.07]",
                badgeBorder: "border-white/15",
              },
            ].map((ch) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => {
                  setShowPlatformPicker(false);
                  if (activeTab !== "brokers" && activeTab !== "channels") {
                    setActiveTab("channels");
                  }
                  setOpenChannelId(ch.id);
                }}
                className="w-full flex items-center justify-between p-3.5 rounded-xl border border-zinc-800 bg-zinc-900/60 hover:border-gold/60 hover:bg-zinc-900 transition text-left group"
              >
                <div className="flex items-center gap-3.5">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl border shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] ${ch.badgeBg} ${ch.badgeBorder}`}
                    style={{ color: ch.accentColor }}
                  >
                    <PlatformLogo id={ch.id} className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="font-bold text-white text-sm group-hover:text-gold transition">{ch.name}</div>
                    <div className="text-xs text-zinc-400">{ch.desc}</div>
                  </div>
                </div>
                <span className="text-xs font-semibold text-gold">Configurar →</span>
              </button>
            ))}
          </div>
        </div>
      </FloatingModal>

      {/* 6. MODAL ESPECÍFICO DE LA PLATAFORMA ABIERTA */}
      <FloatingModal
        open={showForm}
        onClose={closeForm}
        title={`Conectar ${activeModalService.name}`}
        subtitle={`${activeModalService.category} · Conexión directa`}
      >
        <form onSubmit={handleCreate} className="space-y-5">
          {/* Header Visual de la Plataforma Específica */}
          <div className="flex items-center justify-between p-3.5 rounded-xl border border-zinc-800 bg-zinc-900/60">
            <div className="flex items-center gap-3">
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-xl border shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] ${activeModalService.badgeBg} ${activeModalService.badgeBorder}`}
                style={{ color: activeModalService.accentColor }}
              >
                <PlatformLogo id={activeModalService.id} className="h-5 w-5" />
              </div>
              <div>
                <div className="font-bold text-white text-sm">{activeModalService.name}</div>
                <div className="text-[11px] text-zinc-400">{activeModalService.category}</div>
              </div>
            </div>

            {/* Alternar a otra plataforma si el usuario lo desea */}
            <div className="flex items-center gap-1.5">
              {SERVICES.filter((s) => s.id !== "tradingview" && s.id !== form.brokerId).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setForm((f) => ({
                      ...f,
                      brokerId: s.id,
                      accountType: s.id === "mt5" ? "live" : "spot",
                      accountName:
                        s.id === "mt5"
                          ? "Mi Cuenta MT5"
                          : s.id === "binance"
                            ? "Binance Spot"
                            : "Bybit Spot",
                    }));
                  }}
                  className="text-[11px] text-zinc-400 hover:text-white px-2 py-1 rounded-lg bg-zinc-800/80 hover:bg-zinc-800 transition"
                  title={`Cambiar a ${s.name}`}
                >
                  {s.name.split(" ")[0]}
                </button>
              ))}
            </div>
          </div>

          {/* Nombre identificador de la cuenta */}
          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-1">
              Nombre de la cuenta
            </label>
            <input
              type="text"
              value={form.accountName}
              onChange={(e) => setForm((f) => ({ ...f, accountName: e.target.value }))}
              placeholder="Ej. Mi Cuenta Principal"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-xs text-white outline-none focus:border-gold transition"
              required
            />
          </div>

          {form.brokerId === "mt5" ? (
            /* Conexión Directa a la App MetaTrader 5 de PC (Sin contraseñas) */
            <div className="space-y-3.5 rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-white">
                    Enlace directo a MetaTrader 5 (PC)
                  </span>
                  <p className="mt-0.5 text-[11px] text-zinc-400">
                    Sin contraseñas: Orion usa la sesión ya abierta en tu app de MetaTrader 5.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={checkingMt5}
                  onClick={() => void checkMt5Status(true)}
                  className="shrink-0 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-400 transition hover:bg-emerald-500/20 disabled:opacity-40"
                >
                  {checkingMt5 ? "Detectando..." : "Detectar MT5"}
                </button>
              </div>

              {mt5Bridge && (
                <div
                  className={`rounded-lg border px-3 py-2 text-[11px] ${
                    mt5Bridge.connected
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                      : "border-white/10 bg-black/40 text-zinc-300"
                  }`}
                >
                  {mt5Bridge.message}
                </div>
              )}

              <ul className="space-y-1 text-[11px] text-zinc-400">
                <li>1. Abre la aplicación <strong className="text-zinc-200">MetaTrader 5</strong> en tu PC e inicia sesión en tu broker.</li>
                <li>2. Enciende el botón <strong className="text-emerald-400">Algo Trading</strong> (verde) en la barra superior de MT5.</li>
                <li>3. Pulsa el botón turquesa abajo: Orion se enlaza directo sin guardar tu contraseña.</li>
              </ul>

              <div className="border-t border-white/[0.07] pt-2.5">
                <button
                  type="button"
                  onClick={() => setMt5ManualCreds((v) => !v)}
                  className="text-[11px] font-medium text-zinc-500 transition hover:text-gold"
                >
                  {mt5ManualCreds
                    ? "Ocultar credenciales manuales (usar enlace directo sin contraseña)"
                    : "Avanzado: iniciar sesión en MT5 con Login, Servidor y Contraseña"}
                </button>
              </div>

              {mt5ManualCreds && (
                <div className="space-y-3 pt-1">
                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">Servidor del Broker</label>
                    <input
                      type="text"
                      value={form.mtServer}
                      onChange={(e) => setForm((f) => ({ ...f, mtServer: e.target.value }))}
                      placeholder="Ej. Exness-Real o ICMarketsSC-Live"
                      required={mt5ManualCreds}
                      className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs text-white outline-none focus:border-gold"
                    />
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {POPULAR_SERVERS.map((srv) => (
                        <button
                          key={srv}
                          type="button"
                          onClick={() => setForm((f) => ({ ...f, mtServer: srv }))}
                          className="rounded-md border border-zinc-800 bg-zinc-900/80 px-2 py-0.5 text-[10px] text-zinc-400 hover:text-white hover:border-zinc-700 transition"
                        >
                          {srv}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-zinc-400 mb-1">Número de Cuenta (Login)</label>
                      <input
                        type="text"
                        value={form.mtLogin}
                        onChange={(e) => setForm((f) => ({ ...f, mtLogin: e.target.value }))}
                        placeholder="Ej. 1029384"
                        required={mt5ManualCreds}
                        className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs text-white outline-none focus:border-gold font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-xs text-zinc-400 mb-1">Contraseña Comercial</label>
                      <div className="relative">
                        <input
                          type={showPassword ? "text" : "password"}
                          value={form.mtPassword}
                          onChange={(e) => setForm((f) => ({ ...f, mtPassword: e.target.value }))}
                          placeholder="Contraseña comercial"
                          required={mt5ManualCreds}
                          className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 pr-10 text-xs text-white outline-none focus:border-gold"
                          autoComplete="off"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          className="absolute right-2.5 top-2 text-xs text-zinc-500 hover:text-zinc-300"
                        >
                          {showPassword ? "Ocultar" : "Ver"}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* Campos Binance / Bybit REAL */
            <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
              <span className="text-xs font-bold text-white">Credenciales API de {activeModalService.name}</span>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">API Key</label>
                <input
                  type="text"
                  value={form.apiKey}
                  onChange={(e) => setForm((f) => ({ ...f, apiKey: e.target.value }))}
                  placeholder={`Pega tu API Key de ${activeModalService.name}`}
                  required={form.executionMode === "live"}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs text-white outline-none focus:border-gold font-mono"
                  autoComplete="off"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">API Secret</label>
                <div className="relative">
                  <input
                    type={showApiSecret ? "text" : "password"}
                    value={form.apiSecret}
                    onChange={(e) => setForm((f) => ({ ...f, apiSecret: e.target.value }))}
                    placeholder={`Pega tu API Secret de ${activeModalService.name}`}
                    required={form.executionMode === "live"}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 pr-10 text-xs text-white outline-none focus:border-gold font-mono"
                    autoComplete="off"
                  />
                  <button
                    type="button"
                    onClick={() => setShowApiSecret((prev) => !prev)}
                    className="absolute right-2.5 top-2 text-xs text-zinc-500 hover:text-zinc-300"
                  >
                    {showApiSecret ? "Ocultar" : "Ver"}
                  </button>
                </div>
              </div>

              <p className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                <ModuleGlyph id="lock" className="h-3.5 w-3.5 inline text-zinc-400 shrink-0" />
                <span>Permisos recomendados: Solo Lectura y Trading Spot. Nunca habilites retiros.</span>
              </p>
            </div>
          )}

          {/* Botones de acción */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-zinc-800">
            <button
              type="button"
              onClick={closeForm}
              className="rounded-xl px-4 py-2.5 text-xs font-semibold text-zinc-400 hover:text-white transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-gold px-6 py-2.5 text-xs font-bold text-black hover:bg-gold/90 transition shadow-lg shadow-gold/20 disabled:opacity-40"
            >
              {saving
                ? "Conectando..."
                : form.brokerId === "mt5" && !mt5ManualCreds
                  ? "Enlazar directo con MetaTrader 5"
                  : `Vincular y Conectar ${activeModalService.name}`}
            </button>
          </div>
        </form>
      </FloatingModal>
    </div>
  );
}
