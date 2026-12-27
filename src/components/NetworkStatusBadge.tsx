"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface NetworkStatusBadgeProps {
  /** "inline" despliega la telemetría dentro del panel sin recortarse ni tapar botones. */
  variant?: "inline" | "popover";
  rightSlot?: React.ReactNode;
}

export default function NetworkStatusBadge({
  variant = "popover",
  rightSlot,
}: NetworkStatusBadgeProps) {
  const [latency, setLatency] = useState<number | null>(null);
  const [serverOk, setServerOk] = useState<boolean>(true);
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [open, setOpen] = useState<boolean>(false);
  const [checking, setChecking] = useState<boolean>(false);
  const [lastCheck, setLastCheck] = useState<string>("");
  const containerRef = useRef<HTMLDivElement>(null);

  const pingServer = useCallback(async () => {
    if (typeof window === "undefined") return;
    if (!navigator.onLine) {
      setIsOnline(false);
      setServerOk(false);
      setLatency(null);
      return;
    }
    setIsOnline(true);
    setChecking(true);

    const start = performance.now();
    try {
      const res = await fetch(`/api/health?_t=${Date.now()}`, {
        method: "GET",
        headers: { "Cache-Control": "no-cache" },
        signal: AbortSignal.timeout(4000),
      });
      const rtt = Math.round(performance.now() - start);
      setLatency(rtt);
      setServerOk(res.ok || res.status < 500);
      setLastCheck(
        new Date().toLocaleTimeString("es", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      );
    } catch {
      setServerOk(false);
      setLatency((prev) => (prev ? prev : 999));
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void pingServer();
    const interval = setInterval(() => void pingServer(), 12000);

    const onOnline = () => {
      setIsOnline(true);
      void pingServer();
    };
    const onOffline = () => {
      setIsOnline(false);
      setServerOk(false);
      setLatency(null);
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    return () => {
      clearInterval(interval);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [pingServer]);

  useEffect(() => {
    if (!open || variant !== "popover") return;
    function onClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, [open, variant]);

  const tone =
    !isOnline || !serverOk || latency === null || latency >= 400
      ? "bad"
      : latency > 180
        ? "warn"
        : "good";

  const signalBars = tone === "good" ? (latency != null && latency <= 90 ? 4 : 3) : tone === "warn" ? 2 : 1;

  const dotColor =
    tone === "good"
      ? "bg-gold-light shadow-[0_0_8px_rgba(45,212,191,0.85)]"
      : tone === "warn"
        ? "bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.75)]"
        : "bg-red-400 shadow-[0_0_8px_rgba(248,113,113,0.75)]";

  const toneBadge =
    tone === "good"
      ? { text: "Óptimo", cls: "bg-gold/15 text-gold-light border-gold/25" }
      : tone === "warn"
        ? { text: "Moderado", cls: "bg-amber-400/15 text-amber-300 border-amber-400/25" }
        : { text: "Inestable", cls: "bg-red-500/15 text-red-400 border-red-500/25" };

  const textLabel =
    !isOnline
      ? "Sin red"
      : latency === null
        ? "Midiendo..."
        : `${latency} ms`;

  const telemetryBody = (
    <div className="space-y-2 text-[11px]">
      <div className="flex items-center justify-between border-b border-white/[0.07] pb-2">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-300">
            Telemetría
          </span>
          {/* 4-bar live signal indicator */}
          <span className="inline-flex items-end gap-[2px] h-2.5" aria-hidden="true">
            {[1, 2, 3, 4].map((bar) => (
              <span
                key={bar}
                style={{ height: `${bar * 25}%` }}
                className={`w-[2.5px] rounded-full transition-colors ${
                  bar <= signalBars
                    ? tone === "good"
                      ? "bg-gold-light"
                      : tone === "warn"
                        ? "bg-amber-400"
                        : "bg-red-400"
                    : "bg-white/15"
                }`}
              />
            ))}
          </span>
        </div>
        <span className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider ${toneBadge.cls}`}>
          {toneBadge.text}
        </span>
      </div>

      <div className="space-y-1.5 font-mono text-[10.5px]">
        <div className="flex items-center justify-between">
          <span className="text-zinc-500">Latencia RTT</span>
          <span className="font-bold text-white">
            {latency !== null ? `${latency} ms` : "—"}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-zinc-500">Red</span>
          <span className={isOnline ? "font-semibold text-gold-light" : "font-semibold text-red-400"}>
            {isOnline ? "En línea" : "Offline"}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-zinc-500">Servidor Orion</span>
          <span className={serverOk ? "font-semibold text-emerald-400" : "font-semibold text-red-400"}>
            {serverOk ? "Activo" : "Sin respuesta"}
          </span>
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-white/[0.06] pt-2 font-mono text-[9.5px] text-zinc-500">
        <span>{lastCheck ? `Ping ${lastCheck}` : "Sincronizando..."}</span>
        <button
          type="button"
          disabled={checking}
          onClick={() => void pingServer()}
          className="font-semibold text-gold transition hover:text-gold-light disabled:opacity-40"
        >
          {checking ? "Midiendo..." : "Actualizar"}
        </button>
      </div>
    </div>
  );

  if (variant === "inline") {
    return (
      <div
        ref={containerRef}
        className="overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.02] transition-colors"
      >
        <div className="flex items-center justify-between gap-2 px-2.5 py-2">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            title="Ver telemetría de red y latencia"
            className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 font-mono text-[11px] font-medium text-zinc-200 outline-none transition hover:border-gold/40 hover:text-white focus-visible:border-gold/60"
          >
            <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
            <span>{textLabel}</span>
            <svg
              className={`h-3 w-3 text-zinc-500 transition-transform duration-200 ${open ? "rotate-180 text-gold" : ""}`}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
          </button>

          {rightSlot}
        </div>

        {open && (
          <div className="border-t border-white/[0.07] bg-black/35 px-3 py-2.5">
            {telemetryBody}
          </div>
        )}
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Estado de red y latencia con el servidor Orion"
        className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 font-mono text-[11px] font-medium text-white/75 outline-none transition hover:border-gold/40 hover:bg-white/10 focus-visible:border-gold/60"
      >
        <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
        <span>{textLabel}</span>
      </button>

      {open && (
        <div className="absolute right-0 top-[calc(100%+8px)] z-50 w-56 rounded-xl border border-gold/20 bg-[#07090f]/96 p-3 text-xs shadow-[0_18px_48px_rgba(0,0,0,0.85)] backdrop-blur-2xl">
          {telemetryBody}
        </div>
      )}
    </div>
  );
}
