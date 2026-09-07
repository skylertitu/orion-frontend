"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { displayName, getUser } from "@/lib/auth";
import { canLucyTradeAssist, LUCY_FREE_DAILY_MESSAGES } from "@/lib/plans";
import { isStaff } from "@/lib/roles";
import {
  consumeLucyFreeMessage,
  getLucyFreeQuota,
  isLucyTradingRequest,
} from "@/lib/lucyQuota";

interface ChatMessage {
  id: string;
  sender: "user" | "lucy";
  text: string;
  time: string;
}

interface ChatThread {
  id: string;
  title: string;
  updatedAt: number;
  messages: ChatMessage[];
}

const STORAGE_KEY = "orion_lucy_chats_v1";

function nowTime() {
  return new Date().toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" });
}

function extractSymbol(text: string): string {
  const upper = text.toUpperCase();
  const match = upper.match(/\b[A-Z]{2,10}USDT\b/);
  if (match) return match[0];
  if (upper.includes("ETH")) return "ETHUSDT";
  if (upper.includes("SOL")) return "SOLUSDT";
  if (upper.includes("BTC")) return "BTCUSDT";
  return "BTCUSDT";
}

function titleFromText(text: string): string {
  const clean = text.trim().replace(/\s+/g, " ");
  if (!clean) return "Chat nuevo";
  return clean.length > 36 ? `${clean.slice(0, 36)}…` : clean;
}

function welcomeMessage(name: string): ChatMessage {
  return {
    id: "welcome",
    sender: "lucy",
    text: `Hola ${name}. Pregúntame por un par o el estado de Lucy. Este chat usa la API real; no inventa precios ni señales.`,
    time: nowTime(),
  };
}

function newThread(name: string): ChatThread {
  return {
    id: `chat_${Date.now()}`,
    title: "Chat nuevo",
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
  const [quota, setQuota] = useState(() => getLucyFreeQuota());
  const bottomRef = useRef<HTMLDivElement>(null);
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
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [active?.messages.length, loading]);

  function createChat() {
    const thread = newThread(name);
    setThreads((prev) => [thread, ...prev]);
    setActiveId(thread.id);
    setInput("");
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setHistoryOpen(false);
    }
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
                title: t.title === "Chat nuevo" ? titleFromText(text) : t.title,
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
              title: t.title === "Chat nuevo" ? titleFromText(text) : t.title,
              updatedAt: Date.now(),
              messages: [...t.messages, userMsg],
            }
          : t
      )
    );
    if (!textToSend) setInput("");
    setLoading(true);

    const symbol = extractSymbol(text);
    const res = await api.lucy.analyze({
      symbol,
      interval: "15m",
      data: [],
    });

    const pendingReason =
      (res.data as { reason?: string } | undefined)?.reason ||
      res.error ||
      "No pude completar el análisis ahora. Intenta de nuevo en unos segundos.";

    let responseText = pendingReason;
    if (res.success && res.data && "trend" in res.data) {
      const trend = res.data.trend || "neutral";
      const signals = Array.isArray(res.data.signals) ? res.data.signals : [];
      const top = signals[0] as { action?: string; confidence?: number; indicators?: { rsi?: number } } | undefined;
      const rsi = top?.indicators?.rsi;
      const parts = [
        `Análisis ${symbol} (15m): tendencia ${trend}.`,
        rsi != null ? `RSI ${rsi}.` : null,
        top?.action && top.action !== "hold"
          ? `Señal ${top.action} (conf ${(Number(top.confidence || 0) * 100).toFixed(0)}%).`
          : "Sin señal fuerte ahora.",
        res.data.support != null && res.data.resistance != null
          ? `Soporte ~${Number(res.data.support).toFixed(2)} / resistencia ~${Number(res.data.resistance).toFixed(2)}.`
          : null,
      ];
      responseText = parts.filter(Boolean).join(" ");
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

  return (
    <div className="flex h-[calc(100dvh-8.5rem)] min-h-[420px] w-full min-w-0 overflow-hidden text-white">
      {/* History */}
      <aside
        className={`hidden shrink-0 flex-col border-r border-white/10 transition-[width] duration-200 lg:flex ${
          historyOpen ? "w-64" : "w-0 border-r-0"
        }`}
      >
        {historyOpen && (
          <>
            <div className="flex items-center justify-between gap-2 px-3 py-3">
              <span className="text-[12px] uppercase tracking-wide text-white/40">Historial</span>
              <button
                type="button"
                onClick={createChat}
                className="text-[12px] text-gold hover:text-gold-light"
              >
                Nuevo
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {sorted.map((t) => {
                const selected = t.id === active?.id;
                return (
                  <div
                    key={t.id}
                    className={`group flex items-center gap-2 border-l-2 px-3 py-2.5 ${
                      selected
                        ? "border-gold bg-gold/[0.06]"
                        : "border-transparent hover:bg-white/[0.03]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => selectChat(t.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate text-[13px] text-white">{t.title}</p>
                      <p className="mt-0.5 text-[11px] text-white/30">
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
                      className="shrink-0 text-[11px] text-white/20 opacity-0 hover:text-white group-hover:opacity-100"
                      aria-label="Eliminar chat"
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

      {/* Chat */}
      <div className="relative flex min-w-0 flex-1 flex-col">
        <div className="flex h-11 shrink-0 items-center gap-3 border-b border-white/10 px-3">
          <button
            type="button"
            onClick={() => setHistoryOpen((v) => !v)}
            className="text-[12px] text-white/40 hover:text-gold"
            aria-label={historyOpen ? "Ocultar historial" : "Mostrar historial"}
          >
            {historyOpen ? "‹ Historial" : "› Historial"}
          </button>
          <h2 className="truncate text-[14px] text-white">{active?.title || "Lucy IA"}</h2>
          {!unlimited && (
            <span className="hidden text-[11px] text-white/35 sm:inline">
              Cupo {quota.remaining}/{quota.limit}
            </span>
          )}
          {!unlimited && (
            <Link href="/senales" className="ml-auto text-[12px] text-gold hover:text-gold-light sm:ml-0">
              Contratar Señales
            </Link>
          )}
          <button
            type="button"
            onClick={createChat}
            className={`text-[12px] text-gold hover:text-gold-light lg:hidden ${unlimited ? "ml-auto" : ""}`}
          >
            Nuevo
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-6">
          {(active?.messages || []).map((m) => {
            const isUser = m.sender === "user";
            return (
              <div key={m.id} className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}>
                {!isUser && (
                  <span className="mb-1 text-[10px] uppercase tracking-wider text-white/30">Lucy</span>
                )}
                <div
                  className={`max-w-[min(100%,36rem)] text-[13px] leading-relaxed ${
                    isUser ? "text-gold" : "text-white/85"
                  }`}
                >
                  <p>{m.text}</p>
                  <p className={`mt-1 font-mono text-[10px] ${isUser ? "text-gold/50" : "text-white/25"}`}>
                    {m.time}
                  </p>
                </div>
              </div>
            );
          })}
          {loading && (
            <p className="text-[12px] text-white/35">Consultando /api/lucy/analyze…</p>
          )}
          <div ref={bottomRef} />
        </div>

        <form
          onSubmit={onSubmit}
          className="flex shrink-0 items-center gap-3 border-t border-white/10 px-4 py-3 sm:px-6"
        >
          <input
            type="text"
            placeholder="Pregunta o pide un símbolo (BTCUSDT)…"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            className="min-w-0 flex-1 border-b border-white/15 bg-transparent py-2 text-sm text-white outline-none placeholder:text-white/25 focus:border-gold"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="shrink-0 text-[13px] text-gold hover:text-gold-light disabled:opacity-40"
          >
            Enviar
          </button>
        </form>
      </div>

      {/* Mobile history overlay */}
      {historyOpen && (
        <button
          type="button"
          aria-label="Cerrar historial"
          className="absolute inset-0 z-20 bg-black/50 lg:hidden"
          onClick={() => setHistoryOpen(false)}
        />
      )}
      <aside
        className={`absolute inset-y-0 left-0 z-30 flex w-[min(100%,18rem)] flex-col border-r border-white/10 bg-[#07070a] transition-transform duration-200 lg:hidden ${
          historyOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between gap-2 px-3 py-3">
          <span className="text-[12px] uppercase tracking-wide text-white/40">Historial</span>
          <div className="flex items-center gap-3">
            <button type="button" onClick={createChat} className="text-[12px] text-gold">
              Nuevo
            </button>
            <button type="button" onClick={() => setHistoryOpen(false)} className="text-white/40">
              ×
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {sorted.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => selectChat(t.id)}
              className={`block w-full border-l-2 px-3 py-2.5 text-left ${
                t.id === active?.id
                  ? "border-gold bg-gold/[0.06]"
                  : "border-transparent hover:bg-white/[0.03]"
              }`}
            >
              <p className="truncate text-[13px] text-white">{t.title}</p>
              <p className="mt-0.5 text-[11px] text-white/30">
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
    </div>
  );
}
