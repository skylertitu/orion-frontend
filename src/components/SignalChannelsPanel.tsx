"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  api,
  type IntegrationEventType,
  type IntegrationPublicView,
} from "@/lib/api";
import { toast } from "@/lib/toast";
import { confirmAction } from "@/lib/confirm";
import FloatingModal from "@/components/FloatingModal";
import PlatformLogo from "@/components/PlatformLogo";

interface ChannelVisualMeta {
  iconText: string;
  accentColor: string;
  badgeBg: string;
  badgeBorder: string;
  subtitle: string;
  guideTitle: string;
  guideSteps: string[];
}

const CHANNEL_VISUALS: Record<string, ChannelVisualMeta> = {
  discord: {
    iconText: "DC",
    accentColor: "#6366f1",
    badgeBg: "bg-indigo-500/12",
    badgeBorder: "border-indigo-500/30",
    subtitle: "Comunidades y Servidores · Webhooks",
    guideTitle: "Cómo conectar tu servidor o comunidad de Discord",
    guideSteps: [
      "En Discord, abre Editar canal -> Integraciones -> Webhooks.",
      "Crea un webhook nuevo (o selecciona el tuyo) y pulsa Copiar URL del webhook.",
      "Pega la URL abajo, elige qué señales enviar y pulsa Guardar configuración.",
    ],
  },
  whatsapp: {
    iconText: "WA",
    accentColor: "#10b981",
    badgeBg: "bg-emerald-500/12",
    badgeBorder: "border-emerald-500/30",
    subtitle: "Mensajería directa y grupos · Cloud API",
    guideTitle: "Cómo conectar alertas de WhatsApp",
    guideSteps: [
      "Usa Meta WhatsApp Cloud API (Phone Number ID + Access Token + número destino) o un Webhook externo.",
      "Los datos se almacenan cifrados (AES-256-GCM) por usuario.",
      "Guarda y pulsa Probar envío para recibir un mensaje de confirmación.",
    ],
  },
  twitter: {
    iconText: "X",
    accentColor: "#e4e4e7",
    badgeBg: "bg-white/[0.07]",
    badgeBorder: "border-white/15",
    subtitle: "Comunidad pública · Publicación en X",
    guideTitle: "Cómo publicar señales automáticas en X",
    guideSteps: [
      "Configura tus credenciales OAuth 1.0a (API Key + Access Token) o un Webhook puente.",
      "Selecciona si deseas publicar señales detectadas, aperturas o cierres con PnL.",
      "Guarda y verifica el enlace con Probar envío.",
    ],
  },
};

const UPCOMING_CHANNELS = [
  {
    id: "telegram",
    name: "Telegram",
    category: "Canales VIP y Bots de señales",
    iconText: "TG",
    accentColor: "#38bdf8",
    badgeBg: "bg-sky-500/10",
    badgeBorder: "border-sky-500/25",
  },
  {
    id: "slack",
    name: "Slack",
    category: "Equipos y mesas de trading",
    iconText: "SL",
    accentColor: "#a855f7",
    badgeBg: "bg-purple-500/10",
    badgeBorder: "border-purple-500/25",
  },
  {
    id: "custom_webhook",
    name: "Webhook Personalizado",
    category: "n8n, Make y comunidades propias",
    iconText: "WH",
    accentColor: "#14b8a6",
    badgeBg: "bg-teal-500/10",
    badgeBorder: "border-teal-500/25",
  },
];

const EVENT_LABELS: Record<IntegrationEventType, { label: string; desc: string }> = {
  "signal.detected": {
    label: "Señales de compra / venta",
    desc: "Oportunidades detectadas por tus estrategias o Lucy IA",
  },
  "trade.opened": {
    label: "Operaciones abiertas",
    desc: "Confirmación con precio de entrada, SL, TP y ticket",
  },
  "trade.closed": {
    label: "Operaciones cerradas (PnL)",
    desc: "Resultado final en ganancia o pérdida al cerrar",
  },
  "trade.failed": {
    label: "Órdenes rechazadas",
    desc: "Aviso cuando un broker rechaza una orden",
  },
  "risk.alert": {
    label: "Alertas de riesgo",
    desc: "Límites diarios, kill switch o bloqueos de protección",
  },
  custom: {
    label: "Mensajes manuales",
    desc: "Envíos manuales y tarjetas de prueba",
  },
};

const SELECTABLE_EVENTS: IntegrationEventType[] = [
  "signal.detected",
  "trade.opened",
  "trade.closed",
  "trade.failed",
  "risk.alert",
];

// Fallback de esquema si la API todavía no responde
const FALLBACK_CHANNELS: IntegrationPublicView[] = [
  {
    id: "discord",
    name: "Discord",
    category: "messaging",
    description:
      "Envía oportunidades de compra/venta, aperturas, cierres con PnL y alertas de riesgo a tu servidor o comunidad de Discord vía Webhook.",
    capabilities: { outbound: true, inboundWebhook: false, signals: true, alerts: true },
    credentialFields: [
      {
        key: "webhookUrl",
        label: "URL del Webhook de Discord",
        type: "secret",
        required: true,
        placeholder: "https://discord.com/api/webhooks/...",
      },
      {
        key: "channelLabel",
        label: "Nombre del canal o comunidad (opcional)",
        type: "text",
        placeholder: "Ej. #senales-vip · Comunidad Orion",
      },
    ],
    supportedEvents: SELECTABLE_EVENTS,
    status: { configured: false, enabled: false, ready: false, mode: "unconfigured", missingFields: ["webhookUrl"] },
    config: { enabled: false, events: SELECTABLE_EVENTS, credentials: {}, settings: {}, updatedAt: null },
  },
  {
    id: "whatsapp",
    name: "WhatsApp",
    category: "messaging",
    description: "Envía alertas de operaciones y señales a tu WhatsApp vía Meta Cloud API o Webhook.",
    capabilities: { outbound: true, inboundWebhook: true, signals: true, alerts: true },
    credentialFields: [],
    supportedEvents: SELECTABLE_EVENTS,
    status: { configured: false, enabled: false, ready: false, mode: "unconfigured", missingFields: [] },
    config: { enabled: false, events: SELECTABLE_EVENTS, credentials: {}, settings: {}, updatedAt: null },
  },
  {
    id: "twitter",
    name: "X (Twitter)",
    category: "social",
    description: "Publica señales y resultados cerrados de tus estrategias en tu cuenta o comunidad de X.",
    capabilities: { outbound: true, inboundWebhook: false, signals: true, alerts: true },
    credentialFields: [],
    supportedEvents: SELECTABLE_EVENTS,
    status: { configured: false, enabled: false, ready: false, mode: "unconfigured", missingFields: [] },
    config: { enabled: false, events: SELECTABLE_EVENTS, credentials: {}, settings: {}, updatedAt: null },
  },
];

interface SignalChannelsPanelProps {
  integrations: IntegrationPublicView[];
  loading: boolean;
  searchQuery: string;
  onRefresh: () => Promise<void> | void;
  showUpcoming?: boolean;
  compactHeader?: boolean;
  externalProviderId?: string | null;
  onExternalProviderHandled?: () => void;
}

export default function SignalChannelsPanel({
  integrations,
  loading,
  searchQuery,
  onRefresh,
  showUpcoming = true,
  compactHeader = false,
  externalProviderId,
  onExternalProviderHandled,
}: SignalChannelsPanelProps) {
  const [activeProvider, setActiveProvider] = useState<IntegrationPublicView | null>(null);
  const [enabled, setEnabled] = useState(true);
  const [events, setEvents] = useState<IntegrationEventType[]>(SELECTABLE_EVENTS);
  const [credentials, setCredentials] = useState<Record<string, string>>({});
  const [visibleSecrets, setVisibleSecrets] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);

  const channelList = useMemo(() => {
    const source = integrations.length > 0 ? integrations : FALLBACK_CHANNELS;
    // Priorizar Discord primero, luego WhatsApp, luego X
    const order: Record<string, number> = { discord: 0, whatsapp: 1, twitter: 2 };
    return [...source].sort((a, b) => (order[a.id] ?? 9) - (order[b.id] ?? 9));
  }, [integrations]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredChannels = useMemo(() => {
    if (!normalizedQuery) return channelList;
    return channelList.filter((ch) => {
      const visual = CHANNEL_VISUALS[ch.id];
      const hay = `${ch.name} ${ch.id} ${ch.description} ${visual?.subtitle || ""} señales comunidades alertas`.toLowerCase();
      return hay.includes(normalizedQuery);
    });
  }, [channelList, normalizedQuery]);

  const filteredUpcoming = useMemo(() => {
    if (!normalizedQuery) return UPCOMING_CHANNELS;
    return UPCOMING_CHANNELS.filter((u) =>
      `${u.name} ${u.category} ${u.id} canales comunidades señales`.toLowerCase().includes(normalizedQuery)
    );
  }, [normalizedQuery]);

  const openModal = (provider: IntegrationPublicView) => {
    setActiveProvider(provider);
    setEnabled(provider.status.configured ? provider.config.enabled : true);
    setEvents(
      provider.config.events?.length
        ? provider.config.events.filter((e) => e !== "custom")
        : ["signal.detected", "trade.opened", "trade.closed", "risk.alert"]
    );
    const initialCreds: Record<string, string> = {};
    for (const field of provider.credentialFields) {
      initialCreds[field.key] = provider.config.credentials?.[field.key] || "";
    }
    setCredentials(initialCreds);
    setVisibleSecrets({});
  };

  useEffect(() => {
    if (!externalProviderId) return;
    const match = channelList.find((c) => c.id === externalProviderId);
    if (match) {
      openModal(match);
    }
    onExternalProviderHandled?.();
  }, [externalProviderId, channelList, onExternalProviderHandled]);

  const closeModal = () => {
    setActiveProvider(null);
  };

  const toggleEvent = (evt: IntegrationEventType) => {
    setEvents((prev) =>
      prev.includes(evt)
        ? prev.length > 1
          ? prev.filter((e) => e !== evt)
          : prev
        : [...prev, evt]
    );
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeProvider) return;

    setSaving(true);
    const res = await api.integrations.saveConfig(activeProvider.id, {
      enabled,
      events,
      credentials,
    });
    setSaving(false);

    if (res.success && res.data) {
      toast.success(res.message || `Configuración de ${activeProvider.name} guardada.`);
      setActiveProvider(res.data);
      await onRefresh();
    } else {
      toast.error(res.error || `No se pudo guardar ${activeProvider.name}`);
    }
  };

  const handleTest = async (providerId: string, providerName: string) => {
    setTestingId(providerId);
    const res = await api.integrations.test(providerId);
    setTestingId(null);
    if (res.success) {
      toast.success(res.message || `Prueba enviada correctamente a ${providerName}.`);
    } else {
      toast.error(res.error || res.message || `No se pudo verificar ${providerName}.`);
    }
  };

  const handleDisconnect = async () => {
    if (!activeProvider) return;
    const ok = await confirmAction({
      title: `Desconectar ${activeProvider.name}`,
      message: `Se eliminarán las credenciales guardadas de ${activeProvider.name} y dejarán de enviarse señales a este canal.`,
      confirmLabel: "Desconectar",
      tone: "danger",
    });
    if (!ok) return;

    const res = await api.integrations.disconnect(activeProvider.id);
    if (res.success) {
      toast.success(`${activeProvider.name} desconectado.`);
      closeModal();
      await onRefresh();
    } else {
      toast.error(res.error || "No se pudo desconectar el canal");
    }
  };

  const activeVisual = activeProvider
    ? CHANNEL_VISUALS[activeProvider.id] || {
        iconText: activeProvider.name.slice(0, 2).toUpperCase(),
        accentColor: "#14b8a6",
        badgeBg: "bg-gold/10",
        badgeBorder: "border-gold/30",
        subtitle: "Canal de señales y alertas",
        guideTitle: `Configurar ${activeProvider.name}`,
        guideSteps: [],
      }
    : null;

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3
              className={
                compactHeader
                  ? "text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-400"
                  : "text-xs font-semibold uppercase tracking-[0.16em] text-zinc-400"
              }
            >
              Canales de señales y comunidades
            </h3>
            <p className="mt-0.5 text-xs text-zinc-500">
              Conecta servidores de Discord, WhatsApp o X para recibir señales de compra/venta, aperturas y cierres en tiempo real.
            </p>
          </div>
          {loading && <span className="text-[11px] text-zinc-500">Sincronizando canales...</span>}
        </div>

        {filteredChannels.length === 0 ? (
          <p className="py-3 text-xs text-zinc-500">
            Sin canales de señales que coincidan con “{searchQuery.trim()}”.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {filteredChannels.map((ch) => {
              const visual = CHANNEL_VISUALS[ch.id] || {
                iconText: ch.name.slice(0, 2).toUpperCase(),
                accentColor: "#14b8a6",
                badgeBg: "bg-gold/10",
                badgeBorder: "border-gold/30",
                subtitle: "Alertas y señales",
                guideTitle: "",
                guideSteps: [],
              };

              const isReady = ch.status.ready;
              const isConfiguredPaused = ch.status.configured && !ch.status.enabled;
              const isServerWebhook = ch.status.mode === "server_webhook";
              const channelLabel = ch.config.credentials?.channelLabel;
              const activeEventsCount = (ch.config.events || []).filter((e) => e !== "custom").length;

              return (
                <div
                  key={ch.id}
                  className={`group relative flex flex-col justify-between overflow-hidden rounded-[22px] border p-5 backdrop-blur-2xl transition-all duration-200 hover:-translate-y-0.5 ${
                    isReady
                      ? "border-emerald-500/30 bg-[#0a0a0a]/90 shadow-[0_12px_36px_rgba(0,0,0,0.65)] hover:bg-[#0d0d0d]"
                      : isConfiguredPaused
                        ? "border-amber-500/30 bg-[#0a0a0a]/90 hover:bg-[#0d0d0d]"
                        : "border-white/[0.08] bg-[#0a0a0a]/80 hover:border-white/15 hover:bg-[#0d0d0d]"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-8 top-0 h-px opacity-75 transition-opacity group-hover:opacity-100"
                    style={{
                      background: `linear-gradient(90deg, transparent, ${
                        isReady ? "#10b98188" : `${visual.accentColor}77`
                      }, transparent)`,
                    }}
                  />

                  <div>
                    <div className="mb-3.5 flex items-center justify-between gap-2">
                      <div
                        className={`flex h-11 w-11 items-center justify-center rounded-2xl border shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-transform duration-200 group-hover:scale-105 ${visual.badgeBg} ${visual.badgeBorder}`}
                        style={{
                          color: visual.accentColor,
                          boxShadow: `inset 0 1px 0 rgba(255,255,255,0.08), 0 0 20px ${visual.accentColor}1c`,
                        }}
                      >
                        <PlatformLogo id={ch.id} className="h-5 w-5" />
                      </div>

                      {isReady ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-400">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                          {isServerWebhook ? "Canal activo" : "Conectado"}
                        </span>
                      ) : isConfiguredPaused ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-amber-400">
                          <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                          Pausado
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.05] px-2.5 py-0.5 text-[11px] font-medium text-zinc-400">
                          <span className="h-1.5 w-1.5 rounded-full bg-zinc-600" />
                          Sin conectar
                        </span>
                      )}
                    </div>

                    <h4 className="text-sm font-bold text-white">{ch.name}</h4>
                    <p className="mt-0.5 text-[11px] text-zinc-500">
                      {channelLabel || visual.subtitle}
                    </p>

                    {isReady && (
                      <p className="mt-2 text-[10px] font-medium text-zinc-400">
                        {activeEventsCount} tipos de señales activos
                      </p>
                    )}
                  </div>

                  <div className="mt-4 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openModal(ch)}
                      className={`flex-1 rounded-xl py-2 text-xs font-bold transition ${
                        isReady || isConfiguredPaused
                          ? "border border-white/12 bg-white/[0.04] text-zinc-200 hover:border-white/25 hover:text-white"
                          : "bg-white/10 text-white hover:bg-white/20"
                      }`}
                    >
                      {isReady || isConfiguredPaused ? "Configurar" : "Conectar"}
                    </button>
                    {ch.status.configured && (
                      <button
                        type="button"
                        disabled={testingId === ch.id}
                        onClick={() => void handleTest(ch.id, ch.name)}
                        className="rounded-xl border border-gold/25 bg-gold/10 px-3 py-2 text-xs font-semibold text-gold transition hover:bg-gold/20 disabled:opacity-40"
                      >
                        {testingId === ch.id ? "..." : "Probar"}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {showUpcoming && filteredUpcoming.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
            Próximos canales y comunidades
          </h3>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {filteredUpcoming.map((ch) => (
              <div
                key={ch.id}
                className="flex items-center justify-between gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.015] px-3 py-2.5 opacity-80 transition hover:border-white/12 hover:opacity-100"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] ${ch.badgeBg} ${ch.badgeBorder}`}
                    style={{ color: ch.accentColor }}
                  >
                    <PlatformLogo id={ch.id} className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="truncate text-xs font-semibold text-zinc-200">{ch.name}</h4>
                    <p className="truncate text-[10px] text-zinc-500">{ch.category}</p>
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

      {/* Modal de configuración de canal */}
      <FloatingModal
        open={Boolean(activeProvider)}
        onClose={closeModal}
        title={activeProvider ? `Conectar ${activeProvider.name}` : "Conectar canal"}
        subtitle={activeVisual?.subtitle || "Canal de señales y alertas"}
      >
        {activeProvider && activeVisual && (
          <form onSubmit={handleSave} className="space-y-5">
            {/* Cabecera del canal + switch activo */}
            <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-3.5">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] ${activeVisual.badgeBg} ${activeVisual.badgeBorder}`}
                  style={{ color: activeVisual.accentColor }}
                >
                  <PlatformLogo id={activeProvider.id} className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white">{activeProvider.name}</div>
                  <div className="truncate text-[11px] text-zinc-400">
                    {activeProvider.status.mode === "server_webhook"
                      ? "Usando webhook global del servidor (puedes asignar uno propio)"
                      : activeProvider.status.ready
                        ? "Canal activo y enviando señales"
                        : "Configura tus credenciales cifradas"}
                  </div>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={enabled}
                onClick={() => setEnabled((v) => !v)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition ${
                  enabled
                    ? "border-emerald-500/40 bg-emerald-500/25"
                    : "border-white/15 bg-white/[0.06]"
                }`}
                title={enabled ? "Envíos activos" : "Envíos pausados"}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full transition ${
                    enabled ? "translate-x-5 bg-emerald-400" : "translate-x-1 bg-zinc-400"
                  }`}
                />
              </button>
            </div>

            {/* Guía breve */}
            {activeVisual.guideSteps.length > 0 && (
              <div className="rounded-xl border border-white/[0.07] bg-black/40 p-3.5 space-y-1.5">
                <div className="text-[11px] font-semibold text-zinc-300">
                  {activeVisual.guideTitle}
                </div>
                <ol className="space-y-1 text-[11px] leading-relaxed text-zinc-400">
                  {activeVisual.guideSteps.map((step, idx) => (
                    <li key={idx}>
                      <span className="font-mono text-gold mr-1.5">{idx + 1}.</span>
                      {step}
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {/* Campos dinámicos de credenciales */}
            {activeProvider.credentialFields.length > 0 && (
              <div className="space-y-3 rounded-xl border border-white/[0.08] bg-white/[0.015] p-4">
                <div className="text-xs font-semibold text-white">Credenciales cifradas</div>
                {activeProvider.credentialFields.map((field) => {
                  const val = credentials[field.key] ?? "";
                  const isSecret = field.type === "secret";
                  const showPlain = Boolean(visibleSecrets[field.key]);

                  return (
                    <div key={field.key} className="space-y-1">
                      <label className="block text-xs text-zinc-300">
                        {field.label}
                        {field.required && <span className="ml-1 text-gold">*</span>}
                      </label>

                      {field.type === "select" && field.options ? (
                        <select
                          value={val}
                          onChange={(e) =>
                            setCredentials((prev) => ({ ...prev, [field.key]: e.target.value }))
                          }
                          className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs text-white outline-none focus:border-gold"
                        >
                          <option value="">Automático</option>
                          {field.options.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <div className="relative">
                          <input
                            type={isSecret && !showPlain ? "password" : "text"}
                            value={val}
                            onChange={(e) =>
                              setCredentials((prev) => ({ ...prev, [field.key]: e.target.value }))
                            }
                            placeholder={field.placeholder || ""}
                            autoComplete="off"
                            className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 pr-14 text-xs font-mono text-white placeholder:text-zinc-600 outline-none focus:border-gold"
                          />
                          {isSecret && (
                            <button
                              type="button"
                              onClick={() =>
                                setVisibleSecrets((prev) => ({
                                  ...prev,
                                  [field.key]: !prev[field.key],
                                }))
                              }
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-zinc-500 hover:text-zinc-200"
                            >
                              {showPlain ? "Ocultar" : "Ver"}
                            </button>
                          )}
                        </div>
                      )}

                      {field.description && (
                        <p className="text-[10px] text-zinc-500">{field.description}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Eventos suscritos */}
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-white">Qué señales enviar a este canal</div>
              <div className="grid gap-2 sm:grid-cols-2">
                {SELECTABLE_EVENTS.map((evt) => {
                  const selected = events.includes(evt);
                  const meta = EVENT_LABELS[evt];
                  return (
                    <button
                      key={evt}
                      type="button"
                      onClick={() => toggleEvent(evt)}
                      className={`flex flex-col items-start rounded-xl border px-3 py-2.5 text-left transition ${
                        selected
                          ? "border-gold/40 bg-gold/[0.08] text-white"
                          : "border-white/[0.07] bg-white/[0.015] text-zinc-400 hover:border-white/15 hover:text-zinc-200"
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="text-xs font-semibold">{meta.label}</span>
                        <span
                          className={`h-2 w-2 rounded-full ${
                            selected ? "bg-gold" : "bg-zinc-700"
                          }`}
                        />
                      </div>
                      <span className="mt-0.5 text-[10px] text-zinc-500">{meta.desc}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Acciones del modal */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4">
              <div className="flex items-center gap-2">
                {activeProvider.status.configured &&
                  activeProvider.status.mode !== "server_webhook" && (
                    <button
                      type="button"
                      onClick={() => void handleDisconnect()}
                      className="rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-300 transition hover:bg-red-500/20"
                    >
                      Desconectar
                    </button>
                  )}
                {activeProvider.status.configured && (
                  <button
                    type="button"
                    disabled={testingId === activeProvider.id}
                    onClick={() => void handleTest(activeProvider.id, activeProvider.name)}
                    className="rounded-xl border border-white/15 bg-white/[0.05] px-3.5 py-2 text-xs font-semibold text-zinc-200 transition hover:bg-white/[0.1] disabled:opacity-40"
                  >
                    {testingId === activeProvider.id ? "Enviando..." : "Probar envío"}
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-zinc-400 hover:text-white transition"
                >
                  Cerrar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-gold px-5 py-2 text-xs font-bold text-black hover:bg-gold/90 transition shadow-lg shadow-gold/20 disabled:opacity-40"
                >
                  {saving ? "Guardando..." : "Guardar configuración"}
                </button>
              </div>
            </div>
          </form>
        )}
      </FloatingModal>
    </div>
  );
}
