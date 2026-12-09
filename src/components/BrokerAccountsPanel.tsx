"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { api, BrokerAccountPublic, type BrokerStatus } from "@/lib/api";
import { getUser } from "@/lib/auth";
import { isStaff } from "@/lib/roles";
import { toast } from "@/lib/toast";
import FloatingModal from "@/components/FloatingModal";
import { ModuleGlyph } from "@/components/ModuleGlyph";

// Definición enriquecida de servicios de trading soportados
interface ServiceConfig {
  id: string;
  name: string;
  category: string;
  connectionMethod: string;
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
    category: "Cripto Spot & Futuros",
    connectionMethod: "API Keys · Puente 24/7",
    shortDesc: "Opera pares como BTC, ETH y SOL con tus API Keys o en modo Simulación sin riesgo.",
    accentColor: "#f59e0b",
    badgeBg: "bg-amber-500/10",
    badgeBorder: "border-amber-500/30",
    iconText: "BN",
  },
  {
    id: "mt5",
    name: "MetaTrader 5",
    category: "Forex, Acciones y Metales",
    connectionMethod: "Puente Nativo · 24/7",
    shortDesc: "Conexión nativa de escritorio en Windows con tu cuenta de broker. Sin robots ni EAs.",
    accentColor: "#10b981",
    badgeBg: "bg-emerald-500/10",
    badgeBorder: "border-emerald-500/30",
    iconText: "MT5",
  },
  {
    id: "bybit",
    name: "Bybit",
    category: "Criptoactivos & Derivados",
    connectionMethod: "API Keys · Puente 24/7",
    shortDesc: "Conexión directa mediante API para contratos perpetuos y mercado Spot en Bybit.",
    accentColor: "#f97316",
    badgeBg: "bg-orange-500/10",
    badgeBorder: "border-orange-500/30",
    iconText: "BY",
  },
  {
    id: "tradingview",
    name: "TradingView",
    category: "Alertas & Webhooks",
    connectionMethod: "Webhook JSON · 24/7",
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
  "MetaQuotes-Demo",
];

const emptyForm = {
  brokerId: "binance",
  accountName: "",
  accountType: "demo",
  environment: "mainnet",
  executionMode: "demo" as "demo" | "live",
  apiKey: "",
  apiSecret: "",
  mtLogin: "",
  mtPassword: "",
  mtServer: "",
  isPrimary: false,
};

export default function BrokerAccountsPanel() {
  const isAdmin = isStaff(getUser());
  const [accounts, setAccounts] = useState<BrokerAccountPublic[]>([]);
  const [statuses, setStatuses] = useState<BrokerStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [testingId, setTestingId] = useState<number | null>(null);
  const [modeId, setModeId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [showPassword, setShowPassword] = useState(false);
  const [showApiSecret, setShowApiSecret] = useState(false);
  const [showTemplateAccordion, setShowTemplateAccordion] = useState(false);
  const [showTvModal, setShowTvModal] = useState(false);

  // Selector de plataforma cuando se hace clic en "+ Nueva Conexión"
  const [showPlatformPicker, setShowPlatformPicker] = useState(false);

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
    const [accountsRes, brokersRes] = await Promise.all([
      api.brokerAccounts.list(),
      api.engine.brokers(),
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

  useEffect(() => {
    void load();
    void checkMt5Status(false);
    void loadTvConfig();
  }, [load, checkMt5Status, loadTvConfig]);

  function closeForm() {
    setShowForm(false);
    setForm(emptyForm);
    setShowPassword(false);
    setShowApiSecret(false);
  }

  function openForm(brokerId: string, defaultMode: "demo" | "live" = "live") {
    setShowPlatformPicker(false);

    if (brokerId === "tradingview") {
      setShowTvModal(true);
      return;
    }

    const effectiveMode: "demo" | "live" = isAdmin ? defaultMode : "live";

    setForm({
      ...emptyForm,
      brokerId,
      executionMode: effectiveMode,
      accountType: brokerId === "mt5" ? effectiveMode : "spot",
      accountName:
        brokerId === "mt5"
          ? effectiveMode === "demo" ? "MT5 Simulado" : "Mi Cuenta Real MT5"
          : brokerId === "binance"
            ? effectiveMode === "demo" ? "Binance Simulado" : "Binance Spot"
            : effectiveMode === "demo" ? "Bybit Simulado" : "Bybit Spot",
    });
    setShowForm(true);
  }

  function handleSelectPlatformToConnect(brokerId: string) {
    openForm(brokerId, isAdmin ? "demo" : "live");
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

  async function handleMode(accountId: number, mode: "demo" | "live") {
    const current = getUser();
    if (!current) return;
    if (
      mode === "live" &&
      !window.confirm(
        "¿Pasar esta cuenta a REAL (LIVE)?\nLas siguientes órdenes se enviarán al broker de verdad."
      )
    ) {
      return;
    }
    setModeId(accountId);
    const res = await api.brokerAccounts.setMode(current.id, accountId, mode);
    if (res.success && res.data) {
      setAccounts((prev) => prev.map((a) => (a.id === accountId ? res.data! : a)));
      toast.success(res.message || (mode === "live" ? "Cuenta activada en modo REAL" : "Cuenta activada en modo DEMO"));
    } else {
      toast.error(res.error || "No se pudo cambiar el modo de cuenta");
    }
    setModeId(null);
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
    if (!current || !confirm("¿Desvincular esta cuenta? Se eliminará de tus conexiones.")) return;
    const res = await api.brokerAccounts.delete(current.id, accountId);
    if (res.success) {
      toast.success("Cuenta desvinculada");
      void load();
    } else {
      toast.error(res.error || "No se pudo eliminar la cuenta");
    }
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    const current = getUser();
    if (!current) return;

    if (form.executionMode === "live" && form.brokerId !== "mt5" && (!form.apiKey.trim() || !form.apiSecret.trim())) {
      toast.error(`Ingresa tu API Key y API Secret de ${form.brokerId.toUpperCase()} para modo REAL.`);
      return;
    }

    if (form.executionMode === "live" && form.brokerId === "mt5") {
      if (!form.mtLogin.trim() || !form.mtPassword.trim() || !form.mtServer.trim()) {
        toast.error("Para conectar MetaTrader 5 en REAL, ingresa tu Login, Contraseña y Servidor.");
        return;
      }
    }

    setSaving(true);
    const res = await api.brokerAccounts.create({
      userId: current.id,
      brokerId: form.brokerId,
      accountName: form.accountName.trim() || (form.brokerId === "mt5" ? "Cuenta MT5" : `${form.brokerId.toUpperCase()} Spot`),
      accountType: form.brokerId === "mt5" ? form.executionMode : form.accountType,
      environment: "mainnet",
      externalRef: form.brokerId === "mt5" && form.mtLogin ? form.mtLogin.trim() : undefined,
      isPrimary: form.isPrimary || accounts.filter((a) => a.brokerId === form.brokerId).length === 0,
      meta: {
        executionMode: form.executionMode,
        ...(form.mtServer ? { server: form.mtServer.trim() } : {}),
      },
      credentials: {
        apiKey: form.apiKey.trim() || undefined,
        apiSecret: form.brokerId === "mt5" ? form.mtPassword.trim() : (form.apiSecret.trim() || undefined),
      },
    });

    if (res.success) {
      closeForm();
      toast.success(
        form.executionMode === "demo"
          ? "¡Cuenta DEMO activada! Puedes operar de inmediato con precios reales."
          : "¡Cuenta REAL vinculada y sincronizada con éxito!"
      );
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
    if (!confirm("¿Regenerar tu token de TradingView? Deberás actualizar la URL en tus alertas creadas.")) return;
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
    return SERVICES.filter((srv) =>
      srv.id === "tradingview"
        ? Boolean(tvConfig?.webhookUrl)
        : (accountsByBroker.get(srv.id)?.length || 0) > 0
    ).length;
  }, [accountsByBroker, tvConfig]);

  return (
    <div className="space-y-8">
      {/* Resumen compacto en una línea (sin contenedores) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div className="flex items-center gap-4 text-xs">
          <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            {connectedServicesCount} {connectedServicesCount === 1 ? "conectada" : "conectadas"}
          </span>
          <span className="inline-flex items-center gap-1.5 text-zinc-400">
            <span className="h-2 w-2 rounded-full bg-zinc-600" />
            {SERVICES.length - connectedServicesCount} sin conectar
          </span>
        </div>

        <button
          type="button"
          onClick={() => setShowPlatformPicker(true)}
          className="rounded-xl bg-gold px-3.5 py-1.5 text-xs font-bold text-black transition hover:bg-gold-light"
        >
          + Nueva conexión
        </button>
      </div>

      {/* Tarjetas limpias de integraciones */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {SERVICES.map((srv) => {
          const connectedList = accountsByBroker.get(srv.id) || [];
          const isConnected = srv.id === "tradingview" ? Boolean(tvConfig?.webhookUrl) : connectedList.length > 0;
          const primaryAcc = connectedList.find((a) => a.isPrimary) || connectedList[0];
          const isLive = primaryAcc?.executionMode === "live";

          return (
            <div
              key={srv.id}
              className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                isConnected
                  ? "border-emerald-500/30 bg-white/[0.03]"
                  : "border-white/[0.08] bg-white/[0.015] hover:border-white/15"
              }`}
            >
              <div>
                <div className="mb-4 flex items-center justify-between gap-2">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl border font-black text-xs tracking-wide ${srv.badgeBg} ${srv.badgeBorder}`}
                    style={{ color: srv.accentColor }}
                  >
                    {srv.iconText}
                  </div>

                  {isConnected ? (
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        srv.id === "tradingview"
                          ? "bg-emerald-500/12 text-emerald-400"
                          : isLive
                            ? "bg-red-500/12 text-red-400"
                            : "bg-emerald-500/12 text-emerald-400"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          srv.id !== "tradingview" && isLive ? "bg-red-400" : "bg-emerald-400"
                        }`}
                      />
                      {srv.id === "tradingview"
                        ? "Conectada"
                        : !isAdmin
                          ? "Conectada · REAL"
                          : isLive
                            ? "Conectada · REAL"
                            : "Conectada · DEMO"}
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
                  {isConnected && srv.id !== "tradingview"
                    ? primaryAcc?.accountName || primaryAcc?.externalRef || srv.category
                    : srv.category}
                </p>
                <p className="mt-1.5 text-[10px] font-mono text-zinc-400/80">{srv.connectionMethod}</p>
              </div>

              <div className="mt-5 flex items-center gap-2">
                {srv.id === "tradingview" ? (
                  <button
                    type="button"
                    onClick={() => setShowTvModal(true)}
                    className="w-full rounded-xl border border-white/12 bg-white/[0.04] py-2 text-xs font-semibold text-white transition hover:border-white/25 hover:bg-white/[0.08]"
                  >
                    Webhooks
                  </button>
                ) : isConnected ? (
                  <button
                    type="button"
                    onClick={() => openForm(srv.id, isAdmin ? (isLive ? "live" : "demo") : "live")}
                    className="w-full rounded-xl border border-white/12 bg-white/[0.04] py-2 text-xs font-semibold text-zinc-200 transition hover:border-white/25 hover:text-white"
                  >
                    Configurar
                  </button>
                ) : isAdmin ? (
                  <>
                    <button
                      type="button"
                      onClick={() => openForm(srv.id, "demo")}
                      className="flex-1 rounded-xl border border-white/10 bg-transparent py-2 text-xs font-semibold text-zinc-300 transition hover:border-white/25 hover:text-white"
                    >
                      Demo
                    </button>
                    <button
                      type="button"
                      onClick={() => openForm(srv.id, "live")}
                      className="flex-1 rounded-xl bg-white/10 py-2 text-xs font-bold text-white transition hover:bg-white/20"
                    >
                      Conectar
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => openForm(srv.id, "live")}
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

      {/* Integraciones futuras del puente 24/7 */}
      <section className="space-y-3 pt-1">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Próximas integraciones
          </h2>
          <span className="text-[11px] text-zinc-600">Puente 24/7</span>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {FUTURE_SERVICES.map((srv) => (
            <div
              key={srv.id}
              className="flex flex-col justify-between rounded-2xl border border-white/[0.06] bg-white/[0.01] p-4 opacity-75 transition hover:opacity-100 hover:border-white/12"
            >
              <div>
                <div className="mb-3.5 flex items-center justify-between gap-2">
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-xl border font-black text-[11px] tracking-wide ${srv.badgeBg} ${srv.badgeBorder}`}
                    style={{ color: srv.accentColor }}
                  >
                    {srv.iconText}
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-gold/10 px-2.5 py-0.5 text-[10px] font-semibold text-gold/80">
                    Próximamente
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-zinc-200">{srv.name}</h3>
                <p className="mt-0.5 text-[11px] text-zinc-500">{srv.category}</p>
                <p className="mt-1.5 text-[10px] font-mono text-zinc-500">{srv.connectionMethod}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Lista minimalista de cuentas vinculadas (sin cuadros anidados) */}
      {loading ? (
        <p className="text-xs text-zinc-500">Consultando cuentas...</p>
      ) : accounts.length > 0 ? (
        <section className="space-y-3 pt-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Cuentas vinculadas ({accounts.length})
          </h2>

          <div className="divide-y divide-white/[0.07] border-t border-white/[0.07]">
            {accounts.map((acc) => {
              const live = (acc.executionMode || "demo") === "live";
              const isMt5 = acc.brokerId === "mt5";
              const metaObj = (acc.meta || {}) as Record<string, any>;
              const srv = SERVICES.find((s) => s.id === acc.brokerId);

              return (
                <div
                  key={`broker-acc-${acc.id}`}
                  className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        acc.status === "connected" ? "bg-emerald-400" : "bg-zinc-600"
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-white">{acc.accountName}</span>
                        <span className="text-[11px] text-zinc-500">{srv?.name || acc.brokerId}</span>
                        {acc.isPrimary && (
                          <span className="rounded-full bg-gold/15 px-2 py-0.5 text-[10px] font-bold text-gold">
                            Principal
                          </span>
                        )}
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            !isAdmin || live ? "bg-emerald-500/12 text-emerald-400" : "bg-gold/15 text-gold"
                          }`}
                        >
                          {!isAdmin || live ? "REAL" : "DEMO"}
                        </span>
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
                    {isAdmin && (
                      <button
                        type="button"
                        disabled={modeId === acc.id}
                        onClick={() => void handleMode(acc.id, live ? "demo" : "live")}
                        className={`rounded-lg border px-2.5 py-1 text-xs transition ${
                          live
                            ? "border-white/10 text-zinc-300 hover:border-white/25 hover:text-white"
                            : "border-red-500/30 text-red-400 hover:bg-red-500/10"
                        }`}
                      >
                        {modeId === acc.id ? "..." : live ? "A Demo" : "A Real"}
                      </button>
                    )}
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
        open={showPlatformPicker}
        onClose={() => setShowPlatformPicker(false)}
        title="Selecciona la Plataforma a Conectar"
        subtitle="Elige el exchange o broker que deseas vincular a Orion"
      >
        <div className="space-y-3">
          {SERVICES.filter((s) => s.id !== "tradingview").map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => handleSelectPlatformToConnect(s.id)}
              className="w-full flex items-center justify-between p-4 rounded-xl border border-zinc-800 bg-zinc-900/60 hover:border-gold/60 hover:bg-zinc-900 transition text-left group"
            >
              <div className="flex items-center gap-3.5">
                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-xl border font-black text-xs ${s.badgeBg} ${s.badgeBorder}`}
                  style={{ color: s.accentColor }}
                >
                  {s.iconText}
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
      </FloatingModal>

      {/* 6. MODAL ESPECÍFICO DE LA PLATAFORMA ABIERTA */}
      <FloatingModal
        open={showForm}
        onClose={closeForm}
        title={`Conectar ${activeModalService.name}`}
        subtitle={`${activeModalService.category} · ${form.executionMode === "demo" ? "Modo Simulado (DEMO)" : "Modo Real (LIVE)"}`}
      >
        <form onSubmit={handleCreate} className="space-y-5">
          {/* Header Visual de la Plataforma Específica */}
          <div className="flex items-center justify-between p-3.5 rounded-xl border border-zinc-800 bg-zinc-900/60">
            <div className="flex items-center gap-3">
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-xl border font-black text-xs ${activeModalService.badgeBg} ${activeModalService.badgeBorder}`}
                style={{ color: activeModalService.accentColor }}
              >
                {activeModalService.iconText}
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
                      accountName:
                        s.id === "mt5"
                          ? f.executionMode === "demo" ? "MT5 Simulado" : "Mi Cuenta Real MT5"
                          : s.id === "binance"
                            ? f.executionMode === "demo" ? "Binance Simulado" : "Binance Spot"
                            : f.executionMode === "demo" ? "Bybit Simulado" : "Bybit Spot",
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

          {/* Selector de Modo: DEMO vs REAL (solo Admin) */}
          {isAdmin && (
          <div>
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-zinc-900/90 p-1 border border-zinc-800">
              <button
                type="button"
                onClick={() =>
                  setForm((f) => ({
                    ...f,
                    executionMode: "demo",
                    accountType: f.brokerId === "mt5" ? "demo" : f.accountType,
                    accountName:
                      f.brokerId === "mt5"
                        ? "MT5 Simulado"
                        : f.brokerId === "binance"
                          ? "Binance Simulado"
                          : "Bybit Simulado",
                  }))
                }
                className={`rounded-lg py-2 text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                  form.executionMode === "demo"
                    ? "bg-emerald-600 text-white shadow-md shadow-emerald-950/40"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                <ModuleGlyph id="gamepad" className="h-3.5 w-3.5" />
                <span>Modo DEMO (Simulado)</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setForm((f) => ({
                    ...f,
                    executionMode: "live",
                    accountType: f.brokerId === "mt5" ? "live" : f.accountType,
                    accountName:
                      f.brokerId === "mt5"
                        ? "Mi Cuenta Real MT5"
                        : f.brokerId === "binance"
                          ? "Binance Spot"
                          : "Bybit Spot",
                  }))
                }
                className={`rounded-lg py-2 text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                  form.executionMode === "live"
                    ? "bg-red-600 text-white shadow-md shadow-red-950/40"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                <ModuleGlyph id="briefcase" className="h-3.5 w-3.5" />
                <span>Cuenta REAL (En vivo)</span>
              </button>
            </div>
          </div>
          )}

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

          {/* Campos específicos para el modo DEMO */}
          {form.executionMode === "demo" ? (
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4 space-y-2">
              <div className="flex items-center gap-2 text-emerald-400 font-bold text-xs">
                <ModuleGlyph id="check" className="h-3.5 w-3.5" />
                <span>Simulación 100% Sin Riesgo con Cotizaciones en Vivo</span>
              </div>
              <p className="text-xs text-zinc-300 leading-relaxed">
                Operarás con precios reales de mercado de <strong>{activeModalService.name}</strong> sin arriesgar capital ni ingresar claves privadas o contraseñas.
              </p>
            </div>
          ) : form.brokerId === "mt5" ? (
            /* Campos MT5 REAL */
            <div className="space-y-3.5 rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white">Credenciales MetaTrader 5</span>
                <span className="text-[10px] text-emerald-400 font-mono">Conector Nativo PC</span>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Servidor del Broker</label>
                <input
                  type="text"
                  value={form.mtServer}
                  onChange={(e) => setForm((f) => ({ ...f, mtServer: e.target.value }))}
                  placeholder="Ej. Exness-Real o ICMarketsSC-Live"
                  required={form.executionMode === "live"}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs text-white outline-none focus:border-gold"
                />
                {/* Popular servers suggestions chips */}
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
                    required={form.executionMode === "live"}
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
                      required={form.executionMode === "live"}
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

              <p className="text-[11px] text-zinc-500">
                • Orion inicia sesión directamente en tu terminal MetaTrader 5 instalada en Windows. Sin EAs requeridos.
              </p>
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
                : form.executionMode === "demo"
                  ? `Activar ${activeModalService.name} Demo`
                  : `Vincular y Conectar ${activeModalService.name}`}
            </button>
          </div>
        </form>
      </FloatingModal>
    </div>
  );
}
