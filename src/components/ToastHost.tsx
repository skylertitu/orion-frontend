"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { dismissToast, subscribeToasts, type ToastItem, type ToastTone } from "@/lib/toast";
import { loadUiPrefs } from "@/lib/uiPrefs";

const TONE: Record<
  ToastTone,
  {
    title: string;
    iconColor: string;
    iconGlow: string;
    border: string;
    topLine: string;
    bar: string;
  }
> = {
  error: {
    title: "text-red-400",
    iconColor: "text-red-400",
    iconGlow: "bg-red-500/15 ring-1 ring-red-500/30 shadow-[0_0_12px_rgba(239,68,68,0.28)]",
    border: "border-red-500/20",
    topLine: "via-red-500/70",
    bar: "bg-red-500/70",
  },
  success: {
    title: "text-gold-light",
    iconColor: "text-gold-light",
    iconGlow: "bg-gold/15 ring-1 ring-gold/35 shadow-[0_0_12px_rgba(20,184,166,0.35)]",
    border: "border-gold/25",
    topLine: "via-gold/75",
    bar: "bg-gold/75",
  },
  warning: {
    title: "text-amber-300",
    iconColor: "text-amber-300",
    iconGlow: "bg-amber-400/15 ring-1 ring-amber-400/30 shadow-[0_0_12px_rgba(251,191,36,0.25)]",
    border: "border-amber-400/20",
    topLine: "via-amber-400/70",
    bar: "bg-amber-400/70",
  },
  info: {
    title: "text-gold",
    iconColor: "text-gold",
    iconGlow: "bg-gold/12 ring-1 ring-gold/30 shadow-[0_0_12px_rgba(20,184,166,0.3)]",
    border: "border-gold/20",
    topLine: "via-gold/65",
    bar: "bg-gold/65",
  },
};

function ToastToneIcon({ tone }: { tone: ToastTone }) {
  if (tone === "success") {
    return (
      <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
      </svg>
    );
  }
  if (tone === "error") {
    return (
      <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.3}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
      </svg>
    );
  }
  if (tone === "warning") {
    return (
      <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
      </svg>
    );
  }
  return (
    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  );
}

function ttl(tone: ToastTone): number {
  if (tone === "error" || tone === "warning") return 6500;
  return 4000;
}

function playToastBeep(tone: ToastTone) {
  if (!loadUiPrefs().toastSound) return;
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = tone === "error" ? 220 : tone === "warning" ? 330 : 880;
    gain.gain.value = 0.04;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
    osc.onended = () => void ctx.close();
  } catch {
    /* autoplay / unsupported */
  }
}

const EXIT_DURATION_MS = 200;

export default function ToastHost() {
  const [mounted, setMounted] = useState(false);
  const [alerts, setAlerts] = useState<ToastItem[]>([]);
  const [closingIds, setClosingIds] = useState<Record<string, boolean>>({});

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    const timers = new Map<string, ReturnType<typeof setTimeout>>();
    const exitTimers = new Map<string, ReturnType<typeof setTimeout>>();

    const startExit = (id: string) => {
      const t = timers.get(id);
      if (t) clearTimeout(t);
      timers.delete(id);

      if (exitTimers.has(id)) return;
      setClosingIds((prev) => ({ ...prev, [id]: true }));

      const et = setTimeout(() => {
        exitTimers.delete(id);
        setAlerts((prev) => prev.filter((a) => a.id !== id));
        setClosingIds((prev) => {
          const next = { ...prev };
          delete next[id];
          return next;
        });
      }, EXIT_DURATION_MS);

      exitTimers.set(id, et);
    };

    const unsub = subscribeToasts(
      (item) => {
        playToastBeep(item.tone);
        const existingExit = exitTimers.get(item.id);
        if (existingExit) {
          clearTimeout(existingExit);
          exitTimers.delete(item.id);
        }
        setClosingIds((prev) => {
          if (!prev[item.id]) return prev;
          const next = { ...prev };
          delete next[item.id];
          return next;
        });
        setAlerts((prev) => {
          const without = prev.filter((a) => a.id !== item.id);
          return [...without, item].slice(-4);
        });
        const existing = timers.get(item.id);
        if (existing) clearTimeout(existing);
        timers.set(
          item.id,
          setTimeout(() => dismissToast(item.id), ttl(item.tone))
        );
      },
      (id) => {
        startExit(id);
      }
    );

    return () => {
      unsub();
      timers.forEach((t) => clearTimeout(t));
      exitTimers.forEach((t) => clearTimeout(t));
    };
  }, []);

  if (!mounted || alerts.length === 0) return null;

  return createPortal(
    <div className="pointer-events-none fixed right-4 top-12 z-[120] flex w-[min(calc(100%-2rem),310px)] flex-col gap-2">
      {alerts.map((alert) => {
        const tone = TONE[alert.tone];
        const isClosing = Boolean(closingIds[alert.id]);
        const durationMs = ttl(alert.tone);
        return (
          <div
            key={alert.id}
            className={`group pointer-events-auto relative overflow-hidden rounded-xl border ${tone.border} bg-[#06080d]/92 px-3.5 py-2.5 shadow-[0_14px_38px_rgba(0,0,0,0.82)] backdrop-blur-2xl ${
              isClosing ? "animate-orion-toast-out" : "animate-orion-toast-in"
            }`}
            role="status"
          >
            {/* Línea láser superior */}
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent ${tone.topLine} to-transparent`}
            />

            <div className="flex items-center gap-2.5">
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${tone.iconGlow} ${tone.iconColor}`}
              >
                <ToastToneIcon tone={alert.tone} />
              </span>

              <div className="min-w-0 flex-1">
                <div
                  className={`font-mono text-[9.5px] font-bold uppercase tracking-[0.18em] ${tone.title}`}
                >
                  {alert.title}
                </div>
                <p className="mt-0.5 text-[11.5px] leading-snug text-zinc-200">
                  {alert.message}
                </p>
              </div>

              <button
                type="button"
                onClick={() => dismissToast(alert.id)}
                className="shrink-0 rounded-md p-1 text-zinc-500 transition hover:bg-white/[0.06] hover:text-white"
                aria-label="Cerrar notificación"
              >
                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Barra de tiempo restante */}
            {!isClosing && (
              <span
                aria-hidden="true"
                style={{ animationDuration: `${durationMs}ms` }}
                className={`animate-orion-toast-progress pointer-events-none absolute inset-x-0 bottom-0 h-[1.5px] ${tone.bar}`}
              />
            )}
          </div>
        );
      })}
    </div>,
    document.body
  );
}
