"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api, type JupiterStatus, type SystemModuleStatus, type SystemOverview } from "@/lib/api";
import { toast } from "@/lib/toast";
import { ModuleGlyph, moduleKind } from "@/components/ModuleGlyph";

function healthTone(_mod: SystemModuleStatus): string {
  return "border-white/[0.06] bg-white/[0.03]";
}

function statusDot(mod: SystemModuleStatus): string {
  if (!mod.enabled) return "bg-white/20";
  if (mod.health === "ok") return "bg-white/45";
  if (mod.health === "pending") return "bg-white/25";
  return "bg-white/55";
}

export default function MotorIntegrations() {
  const [data, setData] = useState<SystemOverview | null>(null);
  const [jupiter, setJupiter] = useState<JupiterStatus | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const [sys, jup] = await Promise.all([api.admin.system(), api.admin.jupiterStatus()]);
    if (sys.success && sys.data) setData(sys.data);
    if (jup.success && jup.data) setJupiter(jup.data);
    else if (!jup.success) setJupiter({ connected: false, hasKey: false, keySource: "none", keyHint: null, error: jup.error });
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function toggle(mod: SystemModuleStatus) {
    setBusy(mod.id);
    const res = await api.admin.toggleModule(mod.id, !mod.enabled);
    if (res.success && res.data) {
      setData(res.data);
      toast.success(res.message || (mod.enabled ? `${mod.name} apagado para usuarios` : `${mod.name} activado`));
    } else {
      toast.error(res.error || "No se pudo cambiar el módulo");
    }
    setBusy(null);
  }

  async function saveKey(e: FormEvent) {
    e.preventDefault();
    setBusy("jupiter-key");
    const res = await api.admin.setJupiterKey(apiKey);
    if (res.success && res.data) {
      setJupiter(res.data);
      setApiKey("");
      toast.success(res.message || "API key guardada");
      void load();
    } else {
      toast.error(res.error || "No se pudo guardar la key");
    }
    setBusy(null);
  }

  const modules = data?.modules || [];
  const onchain = modules.filter((m) => moduleKind(m.id) === "onchain" && m.id !== "jupiter");
  const rest = modules.filter((m) => moduleKind(m.id) !== "onchain");

  return (
    <div className="w-full space-y-6">
      <div>
        <p className="text-[11px] tracking-wide text-white/35">Protocolos</p>
        <h2 className="mt-1 text-lg font-semibold text-white">Integraciones</h2>
        <p className="mt-1 max-w-xl text-sm text-white/40">
          Conectores del desk. On-chain primero (Jupiter / Solana). Brokers CEX quedan como extra.
        </p>
      </div>

      <article className="border-b border-white/[0.06] pb-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center text-white/45">
              <ModuleGlyph id="jupiter" className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h3 className="font-medium text-white/90">Jupiter (Solana)</h3>
              <p className="text-xs text-white/35">
                Rutas de swap. Key en portal.jup.ag. Demo = Devnet simulado. Live = firma Phantom en Mainnet.
              </p>
            </div>
          </div>
          <span className="text-[12px] text-white/40">
            {loading && !jupiter
              ? "Cargando"
              : jupiter?.connected
                ? "Conectado"
                : jupiter?.hasKey
                  ? "Key inválida"
                  : "Sin key"}
          </span>
        </div>
        <p className="mt-3 text-xs text-zinc-400">
          {loading && !jupiter
            ? "Consultando Jupiter..."
            : jupiter?.error ||
              (jupiter?.sample ? `SOL $${jupiter.sample.usdPrice.toFixed(2)}` : "Esperando ping")}
          {jupiter?.keyHint ? ` · key ${jupiter.keyHint} (${jupiter.keySource})` : ""}
          {jupiter?.solana
            ? ` · ${jupiter.solana.cluster}/${jupiter.solana.executionMode} RPC ${jupiter.solana.rpcOk ? "ok" : "caído"}`
            : ""}
        </p>
        <form onSubmit={saveKey} className="mt-4 flex flex-col gap-2 sm:flex-row">
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="Pega la API key de Jupiter"
            className="flex-1 rounded-xl border border-white/10 bg-transparent px-3 py-2 text-sm text-white outline-none focus:border-white/25"
          />
          <button
            type="submit"
            disabled={busy === "jupiter-key" || !apiKey.trim()}
            className="text-[13px] text-white/80 hover:text-white disabled:opacity-40"
          >
            {busy === "jupiter-key" ? "Guardando..." : "Guardar key"}
          </button>
        </form>
        <div className="mt-3 flex gap-4 text-[12px]">
          <a href="https://portal.jup.ag" target="_blank" rel="noreferrer" className="text-white/50 hover:text-white">
            Abrir Jupiter Portal
          </a>
          <Link href="/trading?tab=jupiter" className="text-white/35 hover:text-white">
            Ver mercados
          </Link>
        </div>
      </article>

      {onchain.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-[12px] text-white/35">On-chain</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {onchain.map((mod) => (
              <IntegrationCard key={mod.id} mod={mod} busy={busy === mod.id} onToggle={() => void toggle(mod)} />
            ))}
          </div>
        </section>
      )}

      <section className="space-y-3">
        <h3 className="text-[12px] text-white/35">Módulos del desk</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {rest.map((mod) => (
            <IntegrationCard key={mod.id} mod={mod} busy={busy === mod.id} onToggle={() => void toggle(mod)} />
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-[12px] text-white/35">Brokers CEX / MT5</h3>
          <Link href="/cuentas" className="text-[12px] text-white/40 hover:text-white">
            Cuentas
          </Link>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {(data?.brokers || []).map((b) => (
            <div key={b.id} className="flex items-center gap-3 py-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center text-white/40">
                <ModuleGlyph id={b.id} className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-white/80">{b.label}</p>
                <p className="text-[11px] text-white/35">
                  {b.connected ? "conectado" : b.message || "offline"}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function IntegrationCard({
  mod,
  busy,
  onToggle,
}: {
  mod: SystemModuleStatus;
  busy: boolean;
  onToggle: () => void;
}) {
  return (
    <article className={`flex flex-col rounded-2xl border p-4 ${healthTone(mod)}`}>
      <div className="flex items-start justify-between gap-2">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center text-white/45">
          <ModuleGlyph id={mod.id} className="h-4 w-4" />
        </span>
        <span className="inline-flex items-center gap-1.5 text-[11px] text-white/40">
          <span className={`h-1.5 w-1.5 rounded-full ${statusDot(mod)}`} />
          {mod.label}
        </span>
      </div>
      <h3 className="mt-3 text-sm font-medium leading-tight text-white/90">{mod.name}</h3>
      <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-white/35">{mod.description}</p>
      {mod.detail && <p className="mt-2 line-clamp-2 text-[12px] text-white/50">{mod.detail}</p>}
      {mod.error && <p className="mt-1 line-clamp-2 text-[12px] text-white/50">{mod.error}</p>}
      <div className="mt-auto flex items-center gap-4 pt-4">
        <button
          type="button"
          disabled={busy}
          onClick={onToggle}
          className="text-[12px] text-white/40 hover:text-white disabled:opacity-40"
        >
          {busy ? "..." : mod.enabled ? "Apagar" : "Activar"}
        </button>
        {mod.href && (
          <Link href={mod.href} className="text-[12px] text-white/35 hover:text-white">
            Ir
          </Link>
        )}
      </div>
    </article>
  );
}
