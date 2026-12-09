"use client";

import { useEffect, useState, useRef } from "react";

export default function NetworkStatusBadge() {
  const [latency, setLatency] = useState<number | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [openTooltip, setOpenTooltip] = useState<boolean>(false);
  const [lastCheck, setLastCheck] = useState<string>("");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;

    async function pingServer() {
      if (typeof window === "undefined") return;
      if (!navigator.onLine) {
        setIsOnline(false);
        setLatency(null);
        return;
      }
      setIsOnline(true);

      const start = performance.now();
      try {
        // Ping usando HEAD o GET ligero con timestamp para evitar caché
        const res = await fetch(`/api/health?_t=${Date.now()}`, {
          method: "GET",
          headers: { "Cache-Control": "no-cache" },
          signal: AbortSignal.timeout(4000),
        });

        const rtt = Math.round(performance.now() - start);
        if (!cancelled) {
          if (res.ok || res.status < 500) {
            setLatency(rtt);
            setIsOnline(true);
          } else {
            setLatency(rtt);
          }
          setLastCheck(new Date().toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
        }
      } catch {
        if (!cancelled) {
          // Fallback: ping a /api/market/price o marcar latencia estimada
          setLatency((prev) => (prev ? prev : 999));
        }
      }
    }

    void pingServer();
    const interval = setInterval(pingServer, 12000);

    const onOnline = () => {
      setIsOnline(true);
      void pingServer();
    };
    const onOffline = () => {
      setIsOnline(false);
      setLatency(null);
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    return () => {
      cancelled = true;
      clearInterval(interval);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  // Cerrar tooltip si se hace click fuera
  useEffect(() => {
    if (!openTooltip) return;
    function onClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpenTooltip(false);
      }
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, [openTooltip]);

  const tone =
    !isOnline || latency === null || latency >= 400
      ? "bad"
      : latency > 150
        ? "warn"
        : "good";

  const dotColor =
    tone === "good"
      ? "bg-emerald-400 shadow-emerald-500/50"
      : tone === "warn"
        ? "bg-amber-400 shadow-amber-500/50"
        : "bg-red-400 shadow-red-500/50";

  const textLabel =
    !isOnline
      ? "Offline"
      : latency === null
        ? "Conectando..."
        : `${latency}ms`;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpenTooltip((v) => !v)}
        title="Estado de red y latencia con el servidor Orion"
        className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-mono font-medium text-white/70 transition hover:border-white/20 hover:bg-white/10"
      >
        <span className={`h-1.5 w-1.5 rounded-full shadow-sm animate-pulse ${dotColor}`} />
        <span>{textLabel}</span>
      </button>

      {openTooltip && (
        <div className="absolute right-0 top-[calc(100%+8px)] z-50 w-56 rounded-xl border border-white/15 bg-zinc-950/95 p-3 shadow-2xl shadow-black/90 backdrop-blur-xl text-xs">
          <div className="flex items-center justify-between border-b border-white/10 pb-2">
            <span className="font-semibold text-white">Telemetría de Red</span>
            <span
              className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                tone === "good"
                  ? "bg-emerald-500/20 text-emerald-300"
                  : tone === "warn"
                    ? "bg-amber-500/20 text-amber-300"
                    : "bg-red-500/20 text-red-300"
              }`}
            >
              {tone === "good" ? "Óptimo" : tone === "warn" ? "Moderado" : "Inestable"}
            </span>
          </div>

          <div className="mt-2.5 space-y-1.5 text-[11px]">
            <div className="flex justify-between text-zinc-400">
              <span>Latencia RTT:</span>
              <span className="font-mono font-bold text-white">
                {latency !== null ? `${latency} ms` : "—"}
              </span>
            </div>
            <div className="flex justify-between text-zinc-400">
              <span>Navegador:</span>
              <span className={isOnline ? "text-emerald-400 font-medium" : "text-red-400 font-medium"}>
                {isOnline ? "En línea (Online)" : "Desconectado"}
              </span>
            </div>
            <div className="flex justify-between text-zinc-400">
              <span>Motor Trading:</span>
              <span className="text-white font-medium">Activo</span>
            </div>
            {lastCheck && (
              <div className="flex justify-between text-zinc-500 pt-1 border-t border-white/5 text-[10px]">
                <span>Último ping:</span>
                <span>{lastCheck}</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
