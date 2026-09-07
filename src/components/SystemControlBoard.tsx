"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { api, type RiskLimits, type SystemModuleStatus, type SystemOverview } from "@/lib/api";
import { toast } from "@/lib/toast";
import { ModuleGlyph } from "@/components/ModuleGlyph";

function tone(_mod: SystemModuleStatus): string {
  return "border-white/[0.06] bg-white/[0.03]";
}

function statusDot(mod: SystemModuleStatus): string {
  if (!mod.enabled) return "bg-white/20";
  if (mod.health === "ok") return "bg-gold";
  if (mod.health === "pending") return "bg-white/35";
  if (mod.health === "paused") return "bg-white/20";
  return "bg-red-400";
}

function statusText(mod: SystemModuleStatus): string {
  if (!mod.enabled) return "text-white/30";
  if (mod.health === "ok") return "text-gold";
  if (mod.health === "pending") return "text-white/45";
  if (mod.health === "paused") return "text-white/30";
  return "text-red-300";
}

export default function SystemControlBoard({ compact = false }: { compact?: boolean }) {
  const [data, setData] = useState<SystemOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [limits, setLimits] = useState<RiskLimits>({
    maxDailyLossUsd: 100,
    maxOrderUsd: 50,
    maxOpenPositions: 3,
    maxErrorStreak: 5,
  });
  const lastRejectAt = useRef<string | null>(null);

  const load = useCallback(async (notify = false) => {
    const res = await api.admin.system();
    if (res.success && res.data) {
      setData(res.data);
      setLoadError(null);
      if (res.data.risk?.limits) setLimits(res.data.risk.limits);
      const reject = res.data.risk?.lastReject;
      if (reject?.at && reject.at !== lastRejectAt.current) {
        if (lastRejectAt.current) toast.error(reject.reason);
        lastRejectAt.current = reject.at;
      }
    } else {
      setLoadError(res.error || "No se pudo leer el estado del motor");
      if (notify) toast.error(res.error || "No se pudo leer el estado del motor");
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load(true);
    const id = setInterval(() => void load(false), compact ? 12000 : 8000);
    return () => clearInterval(id);
  }, [load, compact]);

  async function toggle(mod: SystemModuleStatus) {
    const next = !mod.enabled;
    if (
      !next &&
      !window.confirm(
        `¿Apagar ${mod.name} para los usuarios?\nTú sigues viéndolo como admin. Ellos verán que el módulo no está disponible.`
      )
    ) {
      return;
    }
    setBusy(mod.id);
    const res = await api.admin.toggleModule(mod.id, next);
    if (res.success && res.data) {
      setData(res.data);
      toast.success(res.message || (mod.enabled ? `${mod.name} apagado para usuarios` : `${mod.name} activado`));
    } else {
      toast.error(res.error || "No se pudo cambiar el módulo");
    }
    setBusy(null);
  }

  async function saveLimits(e: FormEvent) {
    e.preventDefault();
    setBusy("risk");
    const res = await api.admin.saveRisk({
      maxDailyLossUsd: Number(limits.maxDailyLossUsd),
      maxOrderUsd: Number(limits.maxOrderUsd),
      maxOpenPositions: Number(limits.maxOpenPositions),
      maxErrorStreak: Number(limits.maxErrorStreak),
    });
    if (res.success && res.data) {
      setData(res.data);
      if (res.data.risk?.limits) setLimits(res.data.risk.limits);
      toast.success(res.message || "Límites de riesgo guardados");
    } else {
      toast.error(res.error || "No se pudieron guardar los límites");
    }
    setBusy(null);
  }

  async function pauseWorker() {
    setBusy("risk");
    const res = await api.admin.pauseRisk("Pausa manual desde Control");
    if (res.success && res.data) {
      setData(res.data);
      toast.success(res.message || "Worker pausado");
    } else {
      toast.error(res.error || "No se pudo pausar el worker");
    }
    setBusy(null);
  }

  async function resumeWorker() {
    setBusy("risk");
    const res = await api.admin.resumeRisk();
    if (res.success && res.data) {
      setData(res.data);
      toast.success(res.message || "Worker reanudado");
    } else {
      toast.error(res.error || "No se pudo reanudar el worker");
    }
    setBusy(null);
  }

  const down = data?.modules.filter((m) => m.enabled && m.health === "down").length ?? 0;
  const paused = data?.modules.filter((m) => !m.enabled).length ?? 0;
  const pending = data?.modules.filter((m) => m.enabled && m.health === "pending").length ?? 0;
  const workerErrors = (data?.worker?.errors ?? [])
    .filter((row) => {
      const text = String(row).trim();
      return text.length > 0 && !/^Cycle:\s*(undefined|null)?\s*$/i.test(text);
    })
    .slice(-8);

  if (compact) {
    return (
      <section className="rounded-2xl border border-zinc-800 bg-zinc-950/80 p-3">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wide text-zinc-500">Control del motor</p>
            <p className="text-xs text-zinc-400">
              {loading && !data
                ? "Cargando estado..."
                : data?.risk?.pausedByRisk
                  ? "Worker pausado por riesgo"
                  : down
                    ? `${down} con error`
                    : pending
                      ? `${pending} pendientes`
                      : paused
                        ? `${paused} apagados`
                        : "Todo en marcha"}
            </p>
          </div>
          <Link href="/trading" className="text-[11px] font-bold uppercase text-gold hover:underline">
            Ver resumen
          </Link>
        </div>
        {loading && !data ? (
          <p className="px-1 py-4 text-xs text-zinc-500">Cargando módulos...</p>
        ) : (
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {(data?.modules || []).map((mod) => (
            <div key={mod.id} className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${tone(mod)}`}>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white/50">
                <ModuleGlyph id={mod.id} className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-white/90">{mod.name}</p>
                <p className="truncate text-[10px] text-white/35">
                  {mod.detail || mod.error || mod.label}
                </p>
              </div>
              <button
                type="button"
                disabled={busy === mod.id}
                onClick={() => void toggle(mod)}
                className="shrink-0 text-[11px] text-white/40 hover:text-white disabled:opacity-40"
              >
                {busy === mod.id ? "..." : mod.enabled ? "Apagar" : "Activar"}
              </button>
            </div>
          ))}
        </div>
        )}
      </section>
    );
  }

  if (loading && !data) {
    return (
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-black text-white">Control del motor</h2>
          <p className="text-sm text-zinc-400">Consultando estado, integraciones y worker. Todavía no hay diagnóstico.</p>
        </div>
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950 px-4 py-10 text-center">
          <p className="text-sm font-bold text-white">Cargando estado del motor...</p>
          <p className="mt-2 text-xs text-zinc-500">
            Base de datos, Firebase y Jupiter se comprueban ahora. No se marca nada como caído hasta que responda el servidor.
          </p>
        </div>
      </section>
    );
  }

  if (loadError && !data) {
    return (
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-black text-white">Control del motor</h2>
          <p className="text-sm text-zinc-400">No se pudo leer el estado. Reintenta cuando el backend esté listo.</p>
        </div>
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-5 text-center">
          <p className="text-sm text-amber-200">{loadError}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setLoadError(null);
              void load(true);
            }}
            className="mt-4 rounded-xl bg-gold px-4 py-2 text-[11px] font-bold uppercase text-black"
          >
            Reintentar
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="w-full space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-white">Control del motor</h2>
          <p className="text-sm text-white/40">
            Resumen de lo que funciona y lo que no: Lucy, mercado, brokers, worker y cuentas. Apaga un módulo para los
            usuarios sin perder tu acceso de admin.
          </p>
        </div>
        <div className="flex flex-wrap gap-4 text-[11px] text-white/35">
          <span>{down} con error</span>
          <span>{pending} pendientes</span>
          <span>{paused} apagados</span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(data?.modules || []).map((mod) => (
          <article key={mod.id} className={`flex flex-col rounded-2xl border p-4 ${tone(mod)}`}>
            <div className="flex items-start justify-between gap-2">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white/45">
                <ModuleGlyph id={mod.id} className="h-4 w-4" />
              </span>
              <span className={`inline-flex items-center gap-1.5 text-[11px] ${statusText(mod)}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${statusDot(mod)}`} />
                {mod.label}
              </span>
            </div>
            <h3 className="mt-3 text-sm font-medium leading-tight text-white/90">{mod.name}</h3>
            <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-white/35">{mod.description}</p>
            {mod.detail && <p className="mt-2 line-clamp-2 text-[12px] text-white/50">{mod.detail}</p>}
            {mod.error && mod.error !== mod.detail && <p className="mt-1 line-clamp-2 text-[12px] text-white/55">{mod.error}</p>}
            {mod.note && <p className="mt-1 text-[11px] text-white/30">Nota: {mod.note}</p>}
            <div className="mt-auto flex items-center gap-4 pt-4">
              <button
                type="button"
                disabled={busy === mod.id}
                onClick={() => void toggle(mod)}
                className="text-[12px] text-white/40 hover:text-white disabled:opacity-40"
              >
                {busy === mod.id ? "..." : mod.enabled ? "Apagar" : "Activar"}
              </button>
              {mod.href && (
                <Link href={mod.href} className="text-[12px] text-white/35 hover:text-white">
                  Ir
                </Link>
              )}
            </div>
          </article>
        ))}
      </div>

      <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-white/35">
        <span>Base de datos {!data ? "…" : data.extras?.database ? "ok" : "caída"}</span>
        <span>Firebase admin {!data ? "…" : data.extras?.firebaseAdmin ? "ok" : "off"}</span>
        <span>Firebase auth {!data ? "…" : data.extras?.firebaseAuth ? "ok" : "off"}</span>
      </div>

      <form onSubmit={saveLimits} className="space-y-4 border-t border-white/[0.06] pt-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-medium text-white/90">Motor de riesgo</h3>
            <p className="text-[12px] text-white/35">
              Corta órdenes nuevas del worker. Cerrar posiciones sigue permitido. 0 desactiva ese límite.
            </p>
          </div>
          <span className="text-[12px] text-white/40">
            {data?.risk?.pausedByRisk
              ? "Pausado por riesgo"
              : !data
                ? "Cargando worker"
                : data?.worker?.running
                  ? "Worker en marcha"
                  : "Worker parado"}
          </span>
        </div>

        {data?.risk?.pausedByRisk && data.risk.pauseReason && (
          <p className="text-xs text-white/45">{data.risk.pauseReason}</p>
        )}
        {data?.risk?.lastReject && (
          <p className="text-xs text-white/50">Último rechazo: {data.risk.lastReject.reason}</p>
        )}

        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          <label className="text-[11px] text-white/35">
            Pérdida diaria máx. (USD)
            <input
              type="number"
              min="0"
              step="1"
              value={limits.maxDailyLossUsd}
              onChange={(e) => setLimits((f) => ({ ...f, maxDailyLossUsd: Number(e.target.value) }))}
              className="mt-1 w-full rounded-xl border border-white/10 bg-transparent px-3 py-2 text-sm text-white outline-none focus:border-white/25"
            />
          </label>
          <label className="text-[11px] text-white/35">
            Tope por orden (USD)
            <input
              type="number"
              min="0"
              step="1"
              value={limits.maxOrderUsd}
              onChange={(e) => setLimits((f) => ({ ...f, maxOrderUsd: Number(e.target.value) }))}
              className="mt-1 w-full rounded-xl border border-white/10 bg-transparent px-3 py-2 text-sm text-white outline-none focus:border-white/25"
            />
          </label>
          <label className="text-[11px] text-white/35">
            Posiciones abiertas máx.
            <input
              type="number"
              min="0"
              step="1"
              value={limits.maxOpenPositions}
              onChange={(e) => setLimits((f) => ({ ...f, maxOpenPositions: Number(e.target.value) }))}
              className="mt-1 w-full rounded-xl border border-white/10 bg-transparent px-3 py-2 text-sm text-white outline-none focus:border-white/25"
            />
          </label>
          <label className="text-[11px] text-white/35">
            Racha de errores
            <input
              type="number"
              min="0"
              step="1"
              value={limits.maxErrorStreak}
              onChange={(e) => setLimits((f) => ({ ...f, maxErrorStreak: Number(e.target.value) }))}
              className="mt-1 w-full rounded-xl border border-white/10 bg-transparent px-3 py-2 text-sm text-white outline-none focus:border-white/25"
            />
          </label>
        </div>

        <p className="text-[11px] text-white/35">
          P&amp;L del día {data?.risk ? `${data.risk.dailyPnlUsd.toFixed(2)} USD` : "—"}
          {typeof data?.risk?.openPositions === "number" ? ` · ${data.risk.openPositions} abiertas` : ""}
          {typeof data?.risk?.errorStreak === "number" ? ` · racha ${data.risk.errorStreak}` : ""}
        </p>

        <div className="flex flex-wrap gap-5">
          <button
            type="submit"
            disabled={busy === "risk"}
            className="text-[13px] text-white/80 hover:text-white disabled:opacity-40"
          >
            {busy === "risk" ? "Guardando..." : "Guardar límites"}
          </button>
          {data?.risk?.pausedByRisk ? (
            <button
              type="button"
              disabled={busy === "risk"}
              onClick={() => void resumeWorker()}
              className="text-[13px] text-white/45 hover:text-white disabled:opacity-40"
            >
              Reanudar worker
            </button>
          ) : (
            <button
              type="button"
              disabled={busy === "risk"}
              onClick={() => void pauseWorker()}
              className="text-[13px] text-white/45 hover:text-white disabled:opacity-40"
            >
              Pausar por riesgo
            </button>
          )}
        </div>
      </form>

      <div className="grid gap-8 border-t border-white/[0.06] pt-6 lg:grid-cols-2">
        <div>
          <h3 className="text-sm font-medium text-white/80">Brokers</h3>
          <div className="mt-3 space-y-2">
            {(data?.brokers || []).map((b) => (
              <div key={b.id} className="flex items-center justify-between gap-3 text-sm">
                <span className="text-white/70">{b.label}</span>
                <span className="text-white/35">
                  {b.connected ? "conectado" : b.error || b.message || "offline"}
                </span>
              </div>
            ))}
            {!data?.brokers?.length && (
              <p className="text-xs text-white/35">
                {data ? "Sin datos de brokers." : "Cargando brokers..."}
              </p>
            )}
          </div>
        </div>
        <div>
          <h3 className="text-sm font-medium text-white/80">Errores recientes</h3>
          {workerErrors.length === 0 ? (
            <p className="mt-3 text-xs text-white/35">
              {!data ? "Cargando worker..." : "Sin errores en el último ciclo."}
            </p>
          ) : (
            <ul className="mt-3 space-y-1 font-mono text-[11px] text-white/45">
              {workerErrors.map((err, i) => (
                <li key={`${err}-${i}`} className="truncate" title={err}>
                  {err}
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-[11px] text-white/30">
            Worker {!data ? "cargando" : data.worker?.running ? "en marcha" : "parado"}
            {data?.worker?.lastCycleAt
              ? ` · último ciclo ${new Date(data.worker.lastCycleAt).toLocaleTimeString("es")}`
              : ""}
            {typeof data?.worker?.openPositions === "number" ? ` · ${data.worker.openPositions} abiertas` : ""}
          </p>
        </div>
      </div>
    </section>
  );
}
