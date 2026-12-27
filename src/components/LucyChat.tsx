"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { api, type LucyAnalysis } from "@/lib/api";
import { displayName, getUser } from "@/lib/auth";
import { canLucyTradeAssist, LUCY_FREE_DAILY_MESSAGES } from "@/lib/plans";
import { isStaff } from "@/lib/roles";
import {
  consumeLucyFreeMessage,
  getLucyFreeQuota,
  isLucyTradingRequest,
} from "@/lib/lucyQuota";
import { ModuleGlyph } from "@/components/ModuleGlyph";
import LucyDirectivesDrawer from "@/components/LucyDirectivesDrawer";

interface ChatMessage {
  id: string;
  sender: "user" | "lucy";
  text: string;
  time: string;
  analysis?: LucyAnalysis;
}

interface ChatThread {
  id: string;
  title: string;
  updatedAt: number;
  messages: ChatMessage[];
}

const STORAGE_KEY = "orion_lucy_chats_v1";

const QUICK_PROMPTS = [
  { label: "Analizar BTC/USDT", prompt: "Analiza BTCUSDT en 15m: tendencia, RSI y soportes" },
  { label: "Tendencia ETH/USDT", prompt: "¿Cuál es la tendencia actual de ETHUSDT?" },
  { label: "Niveles de SOL/USDT", prompt: "Dame soporte y resistencia de SOLUSDT" },
  { label: "Pulso del mercado", prompt: "Estado general de BTCUSDT y señal actual" },
];

function nowTime() {
  return new Date().toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" });
}

const KNOWN_BASES = [
  "BTC", "ETH", "SOL", "BNB", "JUP", "RAY", "WIF", "BONK", "RENDER",
  "PEPE", "SHIB", "AAVE", "ARB", "OP", "XRP", "DOGE", "ADA", "LINK",
  "LTC", "DOT", "TRX", "SUI", "AVAX", "NEAR", "INJ", "APT", "ATOM",
];

function extractSymbol(text: string): string {
  const upper = text.toUpperCase();
  const match = upper.match(/\b[A-Z]{2,10}USDT\b/);
  if (match) return match[0];
  for (const base of KNOWN_BASES) {
    if (new RegExp(`\\b${base}\\b`).test(upper)) return `${base}USDT`;
  }
  return "BTCUSDT";
}

function extractInterval(text: string): string {
  const match = text.toLowerCase().match(/\b(1m|5m|15m|1h|4h|1d)\b/);
  return match ? match[1] : "15m";
}

function fmtCompactPrice(v: number): string {
  if (!Number.isFinite(v)) return "0";
  if (Math.abs(v) >= 1000) return v.toFixed(2);
  if (Math.abs(v) >= 1) return v.toFixed(4);
  if (Math.abs(v) >= 0.01) return v.toFixed(5);
  return v.toFixed(8);
}

function titleFromText(text: string): string {
  const clean = text.trim().replace(/\s+/g, " ");
  if (!clean) return "Nueva conversación";
  return clean.length > 34 ? `${clean.slice(0, 34)}…` : clean;
}

function welcomeMessage(name: string): ChatMessage {
  return {
    id: "welcome",
    sender: "lucy",
    text: `Hola ${name}. Pregúntame por cualquier par o pídeme un análisis en tiempo real. Uso datos reales de mercado y no invento precios ni señales.`,
    time: nowTime(),
  };
}

function newThread(name: string): ChatThread {
  return {
    id: `chat_${Date.now()}`,
    title: "Nueva conversación",
    updatedAt: Date.now(),
    messages: [welcomeMessage(name)],
  };
}

function loadThreads(name: string): ChatThread[] {
  if (typeof window === "undefined") return [newThread(name)];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [newThread(name)];
    const parsed = JSON.parse(raw) as ChatThread[];
    if (!Array.isArray(parsed) || parsed.length === 0) return [newThread(name)];
    return parsed;
  } catch {
    return [newThread(name)];
  }
}

function saveThreads(threads: ChatThread[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(threads));
  } catch {
    /* ignore */
  }
}

export default function LucyChat() {
  const user = getUser();
  const name = displayName(user);
  const unlimited = isStaff(user) || canLucyTradeAssist(user);
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [activeId, setActiveId] = useState<string>("");
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(true);
  const [directivesOpen, setDirectivesOpen] = useState(false);
  const [quota, setQuota] = useState(() => getLucyFreeQuota());
  const staffUser = isStaff(user);
  const messagesScrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const hydrated = useRef(false);

  useEffect(() => {
    const initial = loadThreads(name);
    setThreads(initial);
    setActiveId(initial[0].id);
    hydrated.current = true;
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setHistoryOpen(false);
    }
  }, [name]);

  useEffect(() => {
    if (!hydrated.current || threads.length === 0) return;
    saveThreads(threads);
  }, [threads]);

  const active = useMemo(
    () => threads.find((t) => t.id === activeId) || threads[0],
    [threads, activeId]
  );

  useEffect(() => {
    const el = messagesScrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [active?.messages.length, loading]);

  function createChat() {
    const thread = newThread(name);
    setThreads((prev) => [thread, ...prev]);
    setActiveId(thread.id);
    setInput("");
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setHistoryOpen(false);
    }
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  function selectChat(id: string) {
    setActiveId(id);
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setHistoryOpen(false);
    }
  }

  function deleteChat(id: string) {
    setThreads((prev) => {
      const next = prev.filter((t) => t.id !== id);
      if (next.length === 0) {
        const fresh = newThread(name);
        setActiveId(fresh.id);
        return [fresh];
      }
      if (activeId === id) setActiveId(next[0].id);
      return next;
    });
  }

  async function handleSend(textToSend?: string) {
    const text = (textToSend || input).trim();
    if (!text || loading || !active) return;

    const isDefaultTitle = active.title === "Chat nuevo" || active.title === "Nueva conversación";

    if (isLucyTradingRequest(text) && !unlimited) {
      const paywall: ChatMessage = {
        id: `${Date.now()}-pay`,
        sender: "lucy",
        text: "Para ayuda de trading (comprar, vender, señales u órdenes) necesitas el plan Señales o Analista. El chat básico sigue gratis con cupo diario.",
        time: nowTime(),
      };
      setThreads((prev) =>
        prev.map((t) =>
          t.id === active.id
            ? {
                ...t,
                title: isDefaultTitle ? titleFromText(text) : t.title,
                updatedAt: Date.now(),
                messages: [
                  ...t.messages,
                  { id: `${Date.now()}-u`, sender: "user", text, time: nowTime() },
                  paywall,
                ],
              }
            : t
        )
      );
      if (!textToSend) setInput("");
      return;
    }

    if (!unlimited) {
      const used = consumeLucyFreeMessage();
      setQuota(getLucyFreeQuota());
      if (!used.ok) {
        const paywall: ChatMessage = {
          id: `${Date.now()}-limit`,
          sender: "lucy",
          text: `Llegaste al cupo gratis de ${LUCY_FREE_DAILY_MESSAGES} mensajes hoy. Contrata Señales o Analista para seguir, o vuelve mañana.`,
          time: nowTime(),
        };
        setThreads((prev) =>
          prev.map((t) =>
            t.id === active.id
              ? {
                  ...t,
                  updatedAt: Date.now(),
                  messages: [
                    ...t.messages,
                    { id: `${Date.now()}-u`, sender: "user", text, time: nowTime() },
                    paywall,
                  ],
                }
              : t
          )
        );
        if (!textToSend) setInput("");
        return;
      }
    }

    const userMsg: ChatMessage = {
      id: `${Date.now()}-u`,
      sender: "user",
      text,
      time: nowTime(),
    };

    setThreads((prev) =>
      prev.map((t) =>
        t.id === active.id
          ? {
              ...t,
              title: isDefaultTitle ? titleFromText(text) : t.title,
              updatedAt: Date.now(),
              messages: [...t.messages, userMsg],
            }
          : t
      )
    );
    if (!textToSend) setInput("");
    setLoading(true);

    const symbol = extractSymbol(text);
    const interval = extractInterval(text);
    const res = await api.lucy.analyze({
      symbol,
      interval,
      data: [],
      prompt: text,
    });

    const pendingReason =
      (res.data as { reason?: string } | undefined)?.reason ||
      res.error ||
      "No pude completar el análisis ahora. Intenta de nuevo en unos segundos.";

    let responseText = pendingReason;
    let analysisData: LucyAnalysis | undefined;
    if (res.success && res.data && "trend" in res.data) {
      analysisData = res.data;
      if (res.data.summary) {
        responseText = res.data.summary;
      } else {
        const trend = res.data.trend || "neutral";
        const signals = Array.isArray(res.data.signals) ? res.data.signals : [];
        const top = signals[0] as { action?: string; confidence?: number; indicators?: { rsi?: number } } | undefined;
        const rsi = top?.indicators?.rsi;
        const parts = [
          `Análisis ${symbol} (${interval}): tendencia ${trend}.`,
          rsi != null ? `RSI ${rsi}.` : null,
          top?.action && top.action !== "hold"
            ? `Señal ${top.action} (conf ${(Number(top.confidence || 0) * 100).toFixed(0)}%).`
            : "Sin señal fuerte ahora.",
          res.data.support != null && res.data.resistance != null
            ? `Soporte ~${fmtCompactPrice(Number(res.data.support))} / resistencia ~${fmtCompactPrice(Number(res.data.resistance))}.`
            : null,
        ];
        responseText = parts.filter(Boolean).join(" ");
      }
    } else if (!res.success) {
      responseText = pendingReason;
    }

    setThreads((prev) =>
      prev.map((t) =>
        t.id === active.id
          ? {
              ...t,
              updatedAt: Date.now(),
              messages: [
                ...t.messages,
                {
                  id: `${Date.now()}-l`,
                  sender: "lucy",
                  text: responseText,
                  time: nowTime(),
                  analysis: analysisData,
                },
              ],
            }
          : t
      )
    );
    setLoading(false);
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void handleSend();
  }

  const sorted = useMemo(
    () => [...threads].sort((a, b) => b.updatedAt - a.updatedAt),
    [threads]
  );

  const hasUserMessages = Boolean(active?.messages.some((m) => m.sender === "user"));

  return (
    <div className="relative flex h-full min-h-[460px] w-full min-w-0 overflow-hidden bg-[#060609] text-white">
      {/* Subtle futuristic ambient aurora + grid backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(ellipse 65% 45% at 55% 0%, rgba(20,184,166,0.11), transparent 65%), radial-gradient(ellipse 40% 35% at 85% 85%, rgba(56,189,248,0.05), transparent 70%)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.14]"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.04) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
          maskImage: "radial-gradient(ellipse at center, black 30%, transparent 80%)",
        }}
      />

      {/* Left History Rail (Desktop) */}
      <aside
        className={`relative z-10 hidden shrink-0 flex-col border-r border-white/[0.08] bg-[#08080c]/80 backdrop-blur-xl transition-[width] duration-200 lg:flex ${
          historyOpen ? "w-64" : "w-0 overflow-hidden border-r-0"
        }`}
      >
        {historyOpen && (
          <>
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-white/[0.07] px-4">
              <div className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-gold shadow-[0_0_8px_rgba(20,184,166,0.9)]" />
                <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-400">
                  Sesiones
                </span>
              </div>
              <button
                type="button"
                onClick={createChat}
                className="rounded-lg border border-gold/30 bg-gold/10 px-2.5 py-1 text-[11px] font-semibold text-gold transition hover:bg-gold/20"
              >
                + Nuevo
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto scrollbar-none py-2 px-2 space-y-0.5">
              {sorted.map((t) => {
                const selected = t.id === active?.id;
                return (
                  <div
                    key={t.id}
                    className={`group flex items-center gap-2 rounded-xl px-3 py-2.5 transition ${
                      selected
                        ? "bg-gradient-to-r from-gold/[0.14] to-transparent text-white border-l-2 border-gold"
                        : "text-zinc-400 hover:bg-white/[0.03] hover:text-zinc-200 border-l-2 border-transparent"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => selectChat(t.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate text-xs font-medium">{t.title}</p>
                      <p className="mt-0.5 font-mono text-[10px] text-zinc-600">
                        {new Date(t.updatedAt).toLocaleString("es", {
                          day: "2-digit",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteChat(t.id)}
                      className="shrink-0 text-xs text-zinc-600 opacity-0 transition hover:text-red-400 group-hover:opacity-100"
                      aria-label="Eliminar conversación"
                      title="Eliminar"
                    >
                      ×
                    </button>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </aside>

      {/* Main Futuristic Chat Area */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        {/* Minimal Translucent Top Header */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-white/[0.07] bg-black/20 px-4 pr-12 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setHistoryOpen((v) => !v)}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.02] text-zinc-400 transition hover:border-gold/40 hover:text-gold"
              aria-label={historyOpen ? "Ocultar sesiones" : "Mostrar sesiones"}
              title={historyOpen ? "Ocultar sesiones" : "Mostrar sesiones"}
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h10M4 18h14" />
              </svg>
            </button>

            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-gold/40 bg-gold/10 text-gold shadow-[0_0_16px_rgba(20,184,166,0.3)]">
                <ModuleGlyph id="lucy" className="h-3.5 w-3.5" />
                <span className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full bg-emerald-400 ring-2 ring-[#060609]" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold tracking-wider text-white">LUCY IA</span>
                  <span className="hidden rounded-full border border-gold/25 bg-gold/10 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-widest text-gold sm:inline-block">
                    Neural Core
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {staffUser && (
              <button
                type="button"
                onClick={() => setDirectivesOpen(true)}
                className="rounded-lg border border-gold/30 bg-gold/10 px-2.5 py-1 text-[11px] font-semibold text-gold transition hover:bg-gold/20"
              >
                Directrices
              </button>
            )}
            {!unlimited ? (
              <>
                <span className="hidden font-mono text-[11px] text-zinc-500 sm:inline">
                  {quota.remaining}/{quota.limit} hoy
                </span>
                <Link
                  href="/planes"
                  className="rounded-lg border border-gold/30 bg-gold/10 px-2.5 py-1 text-[11px] font-semibold text-gold transition hover:bg-gold/20"
                >
                  Mejorar plan
                </Link>
              </>
            ) : (
              <span className="hidden items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-emerald-400/90 sm:inline-flex">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                Acceso completo
              </span>
            )}
            <button
              type="button"
              onClick={createChat}
              className="rounded-lg border border-white/10 px-2.5 py-1 text-xs font-semibold text-gold transition hover:border-gold/40 lg:hidden"
            >
              + Nuevo
            </button>
          </div>
        </header>

        {/* Conversation Canvas */}
        <div
          ref={messagesScrollRef}
          className="min-h-0 flex-1 overflow-y-auto scrollbar-none px-4 py-6 sm:px-8"
        >
          {!hasUserMessages ? (
            /* Futuristic Empty / Welcome Hero */
            <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center py-6 text-center">
              {/* Glowing Orbital AI Core */}
              <div className="relative mb-6 flex h-24 w-24 items-center justify-center">
                <div className="absolute inset-0 rounded-full bg-gold/15 blur-2xl animate-pulse" />
                <div
                  className="absolute inset-0 rounded-full border border-gold/30"
                  style={{ animation: "spin 18s linear infinite" }}
                >
                  <span className="absolute -top-1 left-1/2 h-2 w-2 -translate-x-1/2 rounded-full bg-gold shadow-[0_0_10px_rgba(20,184,166,0.95)]" />
                </div>
                <div
                  className="absolute inset-2.5 rounded-full border border-dashed border-white/15"
                  style={{ animation: "spin 28s linear infinite reverse" }}
                />
                <div className="relative flex h-12 w-12 items-center justify-center rounded-full border border-gold/50 bg-gradient-to-b from-gold/25 to-black/90 text-gold shadow-[0_0_30px_rgba(20,184,166,0.35)]">
                  <ModuleGlyph id="lucy" className="h-6 w-6" />
                </div>
              </div>

              <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-gold/80">
                ORION INTELLIGENCE ENGINE
              </p>
              <h1 className="mt-2 bg-gradient-to-b from-white via-white to-zinc-400 bg-clip-text text-2xl font-bold tracking-tight text-transparent sm:text-3xl">
                Hola, {name}
              </h1>
              <p className="mt-2 max-w-md text-xs leading-relaxed text-zinc-400 sm:text-sm">
                Consulta tendencias, niveles clave y estado del mercado en tiempo real.
                Sin datos inventados — conectado directo al motor de Orion.
              </p>

              {/* Futuristic Quick Prompt Pills */}
              <div className="mt-7 grid w-full max-w-xl gap-2.5 sm:grid-cols-2">
                {QUICK_PROMPTS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => void handleSend(item.prompt)}
                    className="group flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-white/[0.025] px-4 py-3 text-left transition hover:border-gold/45 hover:bg-gold/[0.06]"
                  >
                    <span className="text-xs font-medium text-zinc-200 transition group-hover:text-white">
                      {item.label}
                    </span>
                    <svg
                      className="h-3.5 w-3.5 shrink-0 text-zinc-600 transition group-hover:translate-x-0.5 group-hover:text-gold"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2}
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14m-6-6 6 6-6 6" />
                    </svg>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            /* Active Message Stream */
            <div className="mx-auto max-w-3xl space-y-6 pb-4">
              {(active?.messages || []).map((m) => {
                const isUser = m.sender === "user";
                if (isUser) {
                  return (
                    <div key={m.id} className="flex justify-end">
                      <div className="max-w-[82%] rounded-2xl rounded-tr-sm border border-gold/25 bg-gold/[0.11] px-4 py-3 text-sm leading-relaxed text-white backdrop-blur-md">
                        <p className="whitespace-pre-wrap">{m.text}</p>
                        <p className="mt-1.5 text-right font-mono text-[10px] text-gold/60">{m.time}</p>
                      </div>
                    </div>
                  );
                }
                return (
                  <div key={m.id} className="flex items-start gap-3.5">
                    <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-gold/35 bg-gold/10 text-gold shadow-[0_0_14px_rgba(20,184,166,0.2)]">
                      <ModuleGlyph id="lucy" className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-gold/80">
                          Lucy IA
                        </span>
                        <span className="font-mono text-[10px] text-zinc-600">{m.time}</span>
                      </div>
                      <p className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-100">
                        {m.text}
                      </p>
                      {m.analysis?.metrics && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-white/[0.06] pt-2 font-mono text-[11px]">
                          <span className="text-zinc-400">
                            Precio{" "}
                            <strong className="text-white">
                              ${fmtCompactPrice(m.analysis.metrics.price)}
                            </strong>
                          </span>
                          <span
                            className={
                              m.analysis.trend === "bullish"
                                ? "text-emerald-400"
                                : m.analysis.trend === "bearish"
                                  ? "text-red-400"
                                  : "text-zinc-400"
                            }
                          >
                            {m.analysis.trend === "bullish"
                              ? "ALCISTA"
                              : m.analysis.trend === "bearish"
                                ? "BAJISTA"
                                : "NEUTRAL"}
                          </span>
                          {m.analysis.metrics.rsi != null && (
                            <span className="text-zinc-400">
                              RSI <strong className="text-gold">{m.analysis.metrics.rsi.toFixed(1)}</strong>
                            </span>
                          )}
                          <span className="text-zinc-500">
                            S ${fmtCompactPrice(m.analysis.support)} · R ${fmtCompactPrice(m.analysis.resistance)}
                          </span>
                          {m.analysis.metrics.volumeRatio != null && (
                            <span className="text-zinc-500">
                              Vol {m.analysis.metrics.volumeRatio}x
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {loading && (
                <div className="flex items-center gap-3.5">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-gold/40 bg-gold/15 text-gold animate-pulse">
                    <ModuleGlyph id="lucy" className="h-3.5 w-3.5" />
                  </div>
                  <div className="flex items-center gap-2 text-xs text-zinc-400">
                    <span className="inline-flex gap-1">
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-gold [animation-delay:-0.2s]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-gold [animation-delay:-0.1s]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-gold" />
                    </span>
                    <span className="font-mono text-[11px] tracking-wide text-zinc-400">
                      Procesando análisis en tiempo real...
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Floating Futuristic Composer (Elevated pb-14 to stay clear of the bottom dock arrow) */}
        <div className="shrink-0 px-4 pb-14 pt-2 sm:px-8">
          <form
            onSubmit={onSubmit}
            className="mx-auto flex max-w-3xl items-center gap-2.5 rounded-2xl border border-white/[0.12] bg-[#0d0e14]/90 px-4 py-2.5 shadow-[0_12px_40px_rgba(0,0,0,0.65)] backdrop-blur-xl transition focus-within:border-gold/50 focus-within:shadow-[0_0_32px_rgba(20,184,166,0.14)]"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center text-gold/70">
              <ModuleGlyph id="lucy" className="h-4 w-4" />
            </span>

            <input
              ref={inputRef}
              type="text"
              placeholder="Pregúntale a Lucy sobre un par (ej. BTCUSDT, ETHUSDT, SOLUSDT)..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              className="min-w-0 flex-1 bg-transparent py-1 text-sm text-white outline-none placeholder:text-zinc-500"
            />

            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Enviar mensaje"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gold text-black shadow-[0_0_18px_rgba(20,184,166,0.35)] transition hover:bg-gold-light disabled:opacity-30 disabled:shadow-none"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.4}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14m-6-6 6 6-6 6" />
              </svg>
            </button>
          </form>

          <p className="mt-2 text-center font-mono text-[10px] text-zinc-600">
            {unlimited
              ? "Lucy Neural Engine · Análisis conectado al API de Orion"
              : `Cupo gratuito: ${quota.remaining}/${quota.limit} mensajes hoy · Análisis con datos reales`}
          </p>
        </div>
      </div>

      {/* Mobile History Drawer */}
      {historyOpen && (
        <button
          type="button"
          aria-label="Cerrar historial"
          className="absolute inset-0 z-20 bg-black/60 backdrop-blur-xs lg:hidden"
          onClick={() => setHistoryOpen(false)}
        />
      )}
      <aside
        className={`absolute inset-y-0 left-0 z-30 flex w-[min(100%,18rem)] flex-col border-r border-white/10 bg-[#08080c]/95 backdrop-blur-xl transition-transform duration-200 lg:hidden ${
          historyOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-white/10 px-4">
          <span className="text-[11px] font-semibold uppercase tracking-widest text-zinc-400">
            Sesiones
          </span>
          <div className="flex items-center gap-3">
            <button type="button" onClick={createChat} className="text-xs font-semibold text-gold">
              + Nuevo
            </button>
            <button
              type="button"
              onClick={() => setHistoryOpen(false)}
              className="text-zinc-400 hover:text-white"
            >
              ×
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto py-2 px-2 space-y-0.5">
          {sorted.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => selectChat(t.id)}
              className={`block w-full rounded-xl border-l-2 px-3 py-2.5 text-left transition ${
                t.id === active?.id
                  ? "border-gold bg-gold/[0.12] text-white"
                  : "border-transparent text-zinc-400 hover:bg-white/[0.03]"
              }`}
            >
              <p className="truncate text-xs font-medium">{t.title}</p>
              <p className="mt-0.5 font-mono text-[10px] text-zinc-600">
                {new Date(t.updatedAt).toLocaleString("es", {
                  day: "2-digit",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </p>
            </button>
          ))}
        </div>
      </aside>
      <LucyDirectivesDrawer open={directivesOpen} onClose={() => setDirectivesOpen(false)} />
    </div>
  );
}
