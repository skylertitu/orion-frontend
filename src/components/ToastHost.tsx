"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { dismissToast, subscribeToasts, type ToastItem, type ToastTone } from "@/lib/toast";
import { loadUiPrefs } from "@/lib/uiPrefs";

const TONE: Record<ToastTone, { title: string; iconBg: string; iconColor: string }> = {
  error: {
    title: "text-red-400",
    iconBg: "bg-red-500/12",
    iconColor: "text-red-400",
  },
  success: {
    title: "text-zinc-100",
    iconBg: "bg-white/[0.08]",
    iconColor: "text-gold",
  },
  warning: {
    title: "text-amber-300",
    iconBg: "bg-amber-400/12",
    iconColor: "text-amber-300",
  },
  info: {
    title: "text-gold",
    iconBg: "bg-gold/12",
    iconColor: "text-gold",
  },
};

function ToastToneIcon({ tone }: { tone: ToastTone }) {
  if (tone === "success") {
    return (
      <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
      </svg>
    );
  }
  if (tone === "error") {
    return (
      <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2}>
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
  if (tone === "error" || tone === "warning") return 7000;
  return 4500;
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

const EXIT_DURATION_MS = 220;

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
          return [...without, item].slice(-5);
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
    <div className="pointer-events-none fixed right-4 top-4 z-[120] flex w-[min(calc(100%-2rem),360px)] flex-col gap-2.5 md:top-5">
      {alerts.map((alert) => {
        const tone = TONE[alert.tone];
        const isClosing = Boolean(closingIds[alert.id]);
        return (
          <div
            key={alert.id}
            className={`pointer-events-auto rounded-2xl border border-white/[0.08] bg-[#0a0c12]/90 px-3.5 py-3 shadow-[0_16px_44px_rgba(0,0,0,0.75)] backdrop-blur-xl ${
              isClosing ? "animate-orion-toast-out" : "animate-orion-toast-in"
            }`}
            role="status"
          >
            <div className="flex items-start gap-3">
              <span
                className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${tone.iconBg} ${tone.iconColor}`}
              >
                <ToastToneIcon tone={alert.tone} />
              </span>
              <div className="min-w-0 flex-1">
                <div className={`text-[11px] font-semibold uppercase tracking-wider ${tone.title}`}>
                  {alert.title}
                </div>
                <p className="mt-0.5 text-xs leading-5 text-zinc-300">{alert.message}</p>
              </div>
              <button
                type="button"
                onClick={() => dismissToast(alert.id)}
                className="rounded-lg p-1 text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-white"
                aria-label="Cerrar"
              >
                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>
        );
      })}
    </div>,
    document.body
  );
}
