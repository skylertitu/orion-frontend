"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { dismissToast, subscribeToasts, type ToastItem, type ToastTone } from "@/lib/toast";
import { loadUiPrefs } from "@/lib/uiPrefs";
import { SPATIAL_SPRING } from "@/components/MotionPrimitives";

const TONE: Record<
  ToastTone,
  {
    badge: string;
    dot: string;
    border: string;
    bar: string;
  }
> = {
  error: {
    badge: "text-red-400",
    dot: "bg-red-400 shadow-[0_0_10px_rgba(248,113,113,0.75)]",
    border: "border-red-500/25",
    bar: "bg-red-400/70",
  },
  success: {
    badge: "text-emerald-400",
    dot: "bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.75)]",
    border: "border-emerald-500/25",
    bar: "bg-emerald-400/75",
  },
  warning: {
    badge: "text-amber-300",
    dot: "bg-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.7)]",
    border: "border-amber-400/25",
    bar: "bg-amber-400/75",
  },
  info: {
    badge: "text-gold",
    dot: "bg-gold shadow-[0_0_10px_rgba(20,184,166,0.7)]",
    border: "border-gold/25",
    bar: "bg-gold/75",
  },
};

function ToastToneIcon({ tone }: { tone: ToastTone }) {
  if (tone === "success") {
    return (
      <svg className="h-3.5 w-3.5 text-emerald-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
      </svg>
    );
  }
  if (tone === "error") {
    return (
      <svg className="h-3.5 w-3.5 text-red-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
      </svg>
    );
  }
  if (tone === "warning") {
    return (
      <svg className="h-3.5 w-3.5 text-amber-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.1}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
      </svg>
    );
  }
  return (
    <svg className="h-3.5 w-3.5 text-gold" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.1}>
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

export default function ToastHost() {
  const [mounted, setMounted] = useState(false);
  const [alerts, setAlerts] = useState<ToastItem[]>([]);
  const reduced = useReducedMotion();

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    const timers = new Map<string, ReturnType<typeof setTimeout>>();

    const removeAlert = (id: string) => {
      const t = timers.get(id);
      if (t) clearTimeout(t);
      timers.delete(id);
      setAlerts((prev) => prev.filter((a) => a.id !== id));
    };

    const unsub = subscribeToasts(
      (item) => {
        playToastBeep(item.tone);
        setAlerts((prev) => {
          const without = prev.filter(
            (a) => a.id !== item.id && !(a.title === item.title && a.message === item.message)
          );
          return [...without, item].slice(-2);
        });
        const existing = timers.get(item.id);
        if (existing) clearTimeout(existing);
        timers.set(
          item.id,
          setTimeout(() => dismissToast(item.id), ttl(item.tone))
        );
      },
      (id) => {
        removeAlert(id);
      }
    );

    return () => {
      unsub();
      timers.forEach((t) => clearTimeout(t));
    };
  }, []);

  if (!mounted) return null;

  return createPortal(
    <div className="pointer-events-none fixed left-1/2 top-4 z-[120] flex w-[min(calc(100%-2rem),420px)] -translate-x-1/2 flex-col items-center gap-2">
      <AnimatePresence mode="popLayout">
        {alerts.map((alert) => {
          const tone = TONE[alert.tone];
          const durationMs = ttl(alert.tone);
          return (
            <motion.div
              key={alert.id}
              layout
              initial={
                reduced
                  ? { opacity: 0 }
                  : { opacity: 0, y: -14, scale: 0.96, filter: "blur(6px)" }
              }
              animate={
                reduced
                  ? { opacity: 1 }
                  : { opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }
              }
              exit={
                reduced
                  ? { opacity: 0 }
                  : { opacity: 0, y: -10, scale: 0.96, filter: "blur(4px)" }
              }
              transition={reduced ? { duration: 0.14 } : SPATIAL_SPRING}
              className={`pointer-events-auto relative w-full overflow-hidden rounded-2xl border ${tone.border} bg-[#090a0f]/92 px-3.5 py-2.5 shadow-[0_14px_40px_rgba(0,0,0,0.85)] backdrop-blur-2xl`}
              role="status"
            >
              <div className="flex items-center gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center">
                  <ToastToneIcon tone={alert.tone} />
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${tone.dot}`} />
                    <span
                      className={`font-mono text-[9px] font-bold uppercase tracking-[0.16em] ${tone.badge}`}
                    >
                      {alert.title}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs font-normal leading-snug text-zinc-100">
                    {alert.message}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => dismissToast(alert.id)}
                  className="shrink-0 rounded-md p-1 text-zinc-500 transition hover:bg-white/[0.08] hover:text-white"
                  aria-label="Cerrar notificación"
                >
                  <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <span
                aria-hidden="true"
                style={{ animationDuration: `${durationMs}ms` }}
                className={`animate-orion-toast-progress pointer-events-none absolute inset-x-0 bottom-0 h-px ${tone.bar}`}
              />
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>,
    document.body
  );
}
