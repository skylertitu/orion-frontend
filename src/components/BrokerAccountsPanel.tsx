"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { api, BrokerAccountPublic, type BrokerStatus } from "@/lib/api";
import { getUser } from "@/lib/auth";
import { toast } from "@/lib/toast";
import FloatingModal from "@/components/FloatingModal";
import { ModuleGlyph } from "@/components/ModuleGlyph";

// Definición enriquecida de servicios de trading soportados
interface ServiceConfig {
  id: string;
  name: string;
  category: string;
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
    shortDesc: "Recibe señales automáticas de tus indicadores y estrategias vía Webhooks cifrados.",
    accentColor: "#3b82f6",
    badgeBg: "bg-blue-500/10",
    badgeBorder: "border-blue-500/30",
    iconText: "TV",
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

  function openForm(brokerId: string, defaultMode: "demo" | "live" = "demo") {
    setShowPlatformPicker(false);

    if (brokerId === "tradingview") {
      const el = document.getElementById("tradingview-hub");
      if (el) el.scrollIntoView({ behavior: "smooth" });
      return;
    }

    setForm({
      ...emptyForm,
      brokerId,
      executionMode: defaultMode,
      accountType: brokerId === "mt5" ? defaultMode : "spot",
      accountName:
        brokerId === "mt5"
          ? defaultMode === "demo" ? "MT5 Simulado" : "Mi Cuenta Real MT5"
          : brokerId === "binance"
            ? defaultMode === "demo" ? "Binance Simulado" : "Binance Spot"
            : defaultMode === "demo" ? "Bybit Simulado" : "Bybit Spot",
    });
    setShowForm(true);
  }

  function handleSelectPlatformToConnect(brokerId: string) {
    openForm(brokerId, "demo");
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

  return (
    <div className="space-y-8">
      {/* 1. GOOGLE-STYLE HERO BANNER: STATUS & RESUMEN DE SEGURIDAD */}
      <section className="relative overflow-hidden rounded-2xl border border-zinc-800 bg-gradient-to-r from-zinc-950 via-zinc-900/60 to-zinc-950 p-6 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2">
              <span className="flex h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                Centro de Operaciones Seguro
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              Conexiones & Plataformas de Trading
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
              Conecta tu terminal MetaTrader 5 o tus exchanges en un entorno aislado. Todas las credenciales se almacenan localmente y cifradas mediante <strong>AES-256</strong>.
            </p>
          </div>

          {/* Quick Stats Pills */}
          <div className="flex flex-wrap items-center gap-2.5 pt-2 lg:pt-0">
            <div className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/90 px-3.5 py-2 text-xs">
              <span className="font-bold text-white">{accounts.length}</span>
              <span className="text-zinc-400">{accounts.length === 1 ? "cuenta activa" : "cuentas activas"}</span>
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              <span>MT5 Nativo en PC</span>
            </div>
            <button
              type="button"
              onClick={() => setShowPlatformPicker(true)}
              className="flex items-center gap-1.5 rounded-xl bg-gold px-4 py-2 text-xs font-bold text-black hover:bg-gold/90 transition shadow-lg shadow-gold/20"
            >
              <span>+</span>
              <span>Nueva Conexión</span>
            </button>
          </div>
        </div>
      </section>

      {/* 2. GOOGLE SERVICE CARDS GRID */}
      <div>
        <div className="mb-3.5 flex items-center justify-between">
          <h3 className="text-sm font-bold uppercase tracking-wider text-zinc-400">
            Servicios e Integraciones Soportadas
          </h3>
          <span className="text-xs text-zinc-500">Configuración en 1 paso</span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {SERVICES.map((srv) => {
            const connectedList = accountsByBroker.get(srv.id) || [];
            const isConnected = srv.id === "tradingview" ? Boolean(tvConfig?.webhookUrl) : connectedList.length > 0;
            const primaryAcc = connectedList.find((a) => a.isPrimary) || connectedList[0];
            const isLive = primaryAcc?.executionMode === "live";

            return (
              <div
                key={srv.id}
                className={`group relative flex flex-col justify-between rounded-2xl border p-5 transition duration-200 ${
                  isConnected
                    ? "border-zinc-700/80 bg-zinc-900/60 shadow-lg"
                    : "border-zinc-800/80 bg-zinc-950/70 hover:border-zinc-700 hover:bg-zinc-900/40"
                }`}
              >
                {/* Header: Icon & Status Pill */}
                <div>
                  <div className="flex items-start justify-between gap-2 mb-3.5">
                    <div
                      className={`flex h-11 w-11 items-center justify-center rounded-xl border font-black text-sm tracking-wide ${srv.badgeBg} ${srv.badgeBorder}`}
                      style={{ color: srv.accentColor }}
                    >
                      {srv.iconText}
                    </div>

                    {/* Google-style Pill */}
                    {srv.id === "tradingview" ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-500/30 bg-blue-500/10 px-2.5 py-1 text-[11px] font-semibold text-blue-400">
                        <span className="h-1.5 w-1.5 rounded-full bg-blue-400" />
                        Webhook Listo
                      </span>
                    ) : isConnected ? (
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                          isLive
                            ? "border-red-500/30 bg-red-500/10 text-red-400"
                            : "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                        }`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${isLive ? "bg-red-400" : "bg-emerald-400"}`} />
                        {isLive ? "REAL" : "DEMO"}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900/80 px-2.5 py-1 text-[11px] font-medium text-zinc-400">
                        <span className="h-1.5 w-1.5 rounded-full bg-zinc-600" />
                        Sin conectar
                      </span>
                    )}
                  </div>

                  <h4 className="text-base font-bold text-white group-hover:text-white transition">
                    {srv.name}
                  </h4>
                  <p className="text-[11px] font-medium text-zinc-500 mb-2">{srv.category}</p>
                  <p className="text-xs text-zinc-400 leading-relaxed line-clamp-2">{srv.shortDesc}</p>
                </div>

                {/* Footer Actions */}
                <div className="mt-5 pt-3.5 border-t border-zinc-800/80 flex items-center justify-between gap-2">
                  {srv.id === "tradingview" ? (
                    <button
                      type="button"
                      onClick={() => {
                        const el = document.getElementById("tradingview-hub");
                        if (el) el.scrollIntoView({ behavior: "smooth" });
                      }}
                      className="w-full rounded-xl border border-blue-500/30 bg-blue-500/10 py-2 text-xs font-bold text-blue-400 hover:bg-blue-500/20 transition text-center"
                    >
                      Ver Webhooks & Alertas
                    </button>
                  ) : isConnected ? (
                    <div className="flex w-full items-center justify-between gap-2">
                      <div className="truncate text-[11px] font-mono text-zinc-400">
                        {primaryAcc?.accountName || primaryAcc?.externalRef || "Cuenta vinculada"}
                      </div>
                      <button
                        type="button"
                        onClick={() => openForm(srv.id, isLive ? "live" : "demo")}
                        className="rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-[11px] font-semibold text-zinc-200 hover:text-white hover:border-zinc-500 transition"
                      >
                        Ajustes
                      </button>
                    </div>
                  ) : (
                    <div className="flex w-full items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openForm(srv.id, "demo")}
                        className="flex-1 rounded-xl border border-zinc-700 bg-zinc-900 py-2 text-xs font-semibold text-zinc-200 hover:border-zinc-500 hover:text-white transition"
                      >
                        Demo Rápida
                      </button>
                      <button
                        type="button"
                        onClick={() => openForm(srv.id, "live")}
                        className="flex-1 rounded-xl bg-white/10 py-2 text-xs font-bold text-white hover:bg-white/20 transition"
                      >
                        Conectar
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. SECCIÓN: CUENTAS ACTIVAS CONECTADAS */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-white">Tus Cuentas Vinculadas</h3>
            <p className="text-xs text-zinc-400">
              Administra tus sesiones, prueba la conectividad en vivo o alterna entre modo Simulado y Real.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowPlatformPicker(true)}
            className="rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-1.5 text-xs font-semibold text-zinc-200 hover:text-white hover:border-zinc-500 transition"
          >
            + Vincular otra cuenta
          </button>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-8 text-center text-xs text-zinc-500">
            Consultando estado de cuentas...
          </div>
        ) : accounts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-950/40 p-8 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-900 text-zinc-400 mb-3">
              <ModuleGlyph id="bolt" className="h-6 w-6 text-gold" />
            </div>
            <h4 className="text-sm font-bold text-white">Aún no tienes cuentas vinculadas</h4>
            <p className="mx-auto mt-1 max-w-sm text-xs text-zinc-400">
              Activa una cuenta Demo con 1 clic para probar cotizaciones en tiempo real, o conecta tu Binance / MetaTrader 5 en modo Real.
            </p>
            <div className="mt-4 flex justify-center gap-3">
              <button
                type="button"
                onClick={() => openForm("binance", "demo")}
                className="rounded-xl bg-gold px-4 py-2 text-xs font-bold text-black hover:bg-gold/90 transition shadow-md shadow-gold/20"
              >
                Activar Binance Demo
              </button>
              <button
                type="button"
                onClick={() => openForm("mt5", "demo")}
                className="rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-semibold text-zinc-200 hover:text-white hover:border-zinc-500 transition"
              >
                Activar MetaTrader 5 Demo
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {accounts.map((acc) => {
              const live = (acc.executionMode || "demo") === "live";
              const isMt5 = acc.brokerId === "mt5";
              const metaObj = (acc.meta || {}) as Record<string, any>;
              const srv = SERVICES.find((s) => s.id === acc.brokerId);

              return (
                <div
                  key={`broker-acc-${acc.id}`}
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border p-4 bg-zinc-950 transition ${
                    acc.isPrimary ? "border-gold/40 bg-gold/[0.02]" : "border-zinc-800/80 hover:border-zinc-700"
                  }`}
                >
                  {/* Account Info */}
                  <div className="flex items-center gap-3.5">
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border font-black text-xs ${
                        srv?.badgeBg || "bg-zinc-900"
                      } ${srv?.badgeBorder || "border-zinc-800"}`}
                      style={{ color: srv?.accentColor || "#fff" }}
                    >
                      {srv?.iconText || acc.brokerId.toUpperCase().slice(0, 3)}
                    </div>

                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-white text-sm">{acc.accountName}</span>
                        {acc.isPrimary && (
                          <span className="rounded-full bg-gold/15 border border-gold/30 px-2 py-0.5 text-[10px] font-bold text-gold">
                            Principal
                          </span>
                        )}
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold border ${
                            live
                              ? "bg-red-500/10 text-red-400 border-red-500/20"
                              : "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                          }`}
                        >
                          {live ? "REAL" : "DEMO"}
                        </span>
                        <span
                          className={`text-[11px] ${
                            acc.status === "connected" ? "text-emerald-400 font-semibold" : "text-zinc-500"
                          }`}
                        >
                          ● {acc.status === "connected" ? "Conectada" : acc.status}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-400">
                        <span className="capitalize">{srv?.name || acc.brokerId}</span>
                        {acc.externalRef && (
                          <span className="font-mono text-zinc-500">Login: {acc.externalRef}</span>
                        )}
                        {isMt5 && metaObj.server && (
                          <span className="text-zinc-500">Servidor: {metaObj.server}</span>
                        )}
                        {metaObj.balance != null && (
                          <span className="font-mono font-bold text-emerald-400">
                            Balance: ${metaObj.balance} {metaObj.currency || "USD"}
                          </span>
                        )}
                      </div>

                      {acc.lastError && (
                        <p className="text-[11px] text-red-400 mt-1">{acc.lastError}</p>
                      )}
                    </div>
                  </div>

                  {/* Actions Bar */}
                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-zinc-800">
                    <button
                      type="button"
                      onClick={() => void handleTest(acc.id)}
                      disabled={testingId === acc.id}
                      className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:text-white hover:border-zinc-500 transition disabled:opacity-40"
                    >
                      {testingId === acc.id ? "Comprobando..." : "↻ Probar"}
                    </button>

                    <button
                      type="button"
                      disabled={modeId === acc.id}
                      onClick={() => void handleMode(acc.id, live ? "demo" : "live")}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                        live
                          ? "border-zinc-700 bg-zinc-900 text-zinc-300 hover:text-white"
                          : "border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20"
                      }`}
                    >
                      {modeId === acc.id ? "..." : live ? "Pasar a Demo" : "Pasar a Real"}
                    </button>

                    {!acc.isPrimary && (
                      <button
                        type="button"
                        onClick={() => void handlePrimary(acc.id)}
                        className="rounded-xl px-2.5 py-1.5 text-xs text-zinc-400 hover:text-white transition"
                        title="Marcar como cuenta principal"
                      >
                        Hacer principal
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleDelete(acc.id)}
                      className="rounded-xl px-2.5 py-1.5 text-xs text-zinc-500 hover:text-red-400 transition"
                      title="Desvincular esta cuenta"
                    >
                      Desvincular
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 4. GOOGLE CLOUD STYLE WEBHOOKS HUB (TRADINGVIEW) */}
      <section id="tradingview-hub" className="rounded-2xl border border-zinc-800 bg-zinc-950 p-6 space-y-5 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-800/80 pb-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-500/10 border border-blue-500/30 text-blue-400 font-black text-sm">
              TV
            </div>
            <div>
              <h3 className="text-base font-bold text-white">TradingView Webhooks</h3>
              <p className="text-xs text-zinc-400">
                Pega tu URL y token en la casilla de Webhook de TradingView para ejecutar compras y ventas con tus alertas.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleRegenerateToken()}
            className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-300 hover:text-white hover:border-zinc-500 transition self-start sm:self-auto"
          >
            Regenerar Token
          </button>
        </div>

        {tvLoading || !tvConfig ? (
          <p className="text-xs text-zinc-500">Cargando credenciales de TradingView...</p>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-4 space-y-1.5">
                <label className="block text-xs font-semibold text-zinc-400">
                  Webhook URL (Pégala en TradingView)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={tvConfig.webhookUrl}
                    className="flex-1 rounded-lg border border-zinc-800 bg-black/60 px-3 py-2 text-xs font-mono text-zinc-200 outline-none select-all"
                  />
                  <button
                    type="button"
                    onClick={() => void copyToClipboard(tvConfig.webhookUrl, "webhookUrl")}
                    className="rounded-lg bg-zinc-800 hover:bg-zinc-700 px-3 py-2 text-xs font-semibold text-white transition"
                  >
                    {copiedKey === "webhookUrl" ? "Copiado" : "Copiar"}
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-4 space-y-1.5">
                <label className="block text-xs font-semibold text-zinc-400">
                  Token Secreto de Autenticación
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="password"
                    readOnly
                    value={tvConfig.token}
                    className="flex-1 rounded-lg border border-zinc-800 bg-black/60 px-3 py-2 text-xs font-mono text-zinc-200 outline-none select-all"
                  />
                  <button
                    type="button"
                    onClick={() => void copyToClipboard(tvConfig.token, "token")}
                    className="rounded-lg bg-zinc-800 hover:bg-zinc-700 px-3 py-2 text-xs font-semibold text-white transition"
                  >
                    {copiedKey === "token" ? "Copiado" : "Copiar"}
                  </button>
                </div>
              </div>
            </div>

            {/* Accordion for JSON formats */}
            <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/30 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowTemplateAccordion((prev) => !prev)}
                className="w-full flex items-center justify-between p-3.5 text-xs font-semibold text-zinc-300 hover:text-white transition"
              >
                <span>Formatos de Alerta para TradingView (JSON)</span>
                <span className="text-zinc-500">{showTemplateAccordion ? "Ocultar ▲" : "Ver Plantillas ▼"}</span>
              </button>

              {showTemplateAccordion && (
                <div className="p-4 border-t border-zinc-800 grid gap-4 md:grid-cols-2">
                  <div className="rounded-xl border border-zinc-800 bg-black/40 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-white">Plantilla Binance (Cripto)</span>
                      <button
                        type="button"
                        onClick={() =>
                          void copyToClipboard(JSON.stringify(tvConfig.examples.binance, null, 2), "binanceJson")
                        }
                        className="text-[11px] font-bold text-gold hover:underline"
                      >
                        {copiedKey === "binanceJson" ? "Copiado" : "Copiar Formato"}
                      </button>
                    </div>
                    <pre className="rounded-lg bg-black/80 p-2 text-[10px] font-mono text-zinc-300 overflow-x-auto">
                      {JSON.stringify(tvConfig.examples.binance, null, 2)}
                    </pre>
                  </div>

                  <div className="rounded-xl border border-zinc-800 bg-black/40 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-white">Plantilla MetaTrader 5 (Forex / Oro)</span>
                      <button
                        type="button"
                        onClick={() =>
                          void copyToClipboard(JSON.stringify(tvConfig.examples.mt5, null, 2), "mt5Json")
                        }
                        className="text-[11px] font-bold text-gold hover:underline"
                      >
                        {copiedKey === "mt5Json" ? "Copiado" : "Copiar Formato"}
                      </button>
                    </div>
                    <pre className="rounded-lg bg-black/80 p-2 text-[10px] font-mono text-zinc-300 overflow-x-auto">
                      {JSON.stringify(tvConfig.examples.mt5, null, 2)}
                    </pre>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </section>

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

          {/* Selector de Modo: DEMO vs REAL */}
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
