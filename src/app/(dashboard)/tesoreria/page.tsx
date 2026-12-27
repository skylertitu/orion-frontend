"use client";

import { useState } from "react";
import { displayName, getUser } from "@/lib/auth";
import { isStaff, isSuperAdmin } from "@/lib/roles";
import PlanGate from "@/components/PlanGate";
import WalletConnectPanel, { type WalletTreasurySummary } from "@/components/WalletConnectPanel";
import { ModuleGlyph } from "@/components/ModuleGlyph";

export default function TesoreriaPage() {
  const user = getUser();
  const staff = isStaff(user);
  const superAdmin = isSuperAdmin(user);
  const [openTrigger, setOpenTrigger] = useState(0);
  const [summary, setSummary] = useState<WalletTreasurySummary>({
    count: 0,
    totalSol: 0,
    primaryLabel: null,
    cluster: "devnet",
  });

  const clusterLabel = summary.cluster === "mainnet-beta" ? "Solana Mainnet" : "Solana Devnet";

  return (
    <PlanGate capability="wallets">
      <div className="mx-auto flex w-full max-w-5xl min-w-0 flex-col gap-10 text-white">
        {/* Encabezado limpio estilo Suscripción */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">Tesorería</h1>
            <p className="mt-1 text-xs text-zinc-400">
              {displayName(user)} · {staff ? (superAdmin ? "Superadmin" : "Administrador") : "Cuenta de usuario"} · Wallets on-chain
            </p>
          </div>

          <button
            type="button"
            onClick={() => setOpenTrigger((n) => n + 1)}
            className="inline-flex items-center gap-2 rounded-xl bg-gold px-4 py-2 text-xs font-bold text-black transition hover:bg-gold-light"
          >
            <ModuleGlyph id="wallet" className="h-3.5 w-3.5" />
            Vincular wallet
          </button>
        </div>

        {/* Resumen limpio separado por líneas finas */}
        <div className="grid gap-6 border-y border-white/10 py-6 sm:grid-cols-3">
          <div>
            <span className="text-[11px] uppercase tracking-wider text-zinc-500">Saldo total SOL</span>
            <p className="mt-1.5 font-mono text-xl font-bold text-gold">
              {summary.totalSol.toLocaleString("en-US", {
                minimumFractionDigits: 4,
                maximumFractionDigits: 6,
              })}{" "}
              SOL
            </p>
            <p className="mt-1 text-xs text-zinc-500">Suma consolidada de tus wallets vinculadas.</p>
          </div>

          <div>
            <span className="text-[11px] uppercase tracking-wider text-zinc-500">Wallets activas</span>
            <div className="mt-1.5 flex items-center gap-2">
              <span className="text-xl font-bold text-white">{summary.count}</span>
              {summary.primaryLabel && (
                <span className="text-xs text-zinc-400">· Principal: {summary.primaryLabel}</span>
              )}
            </div>
            <p className="mt-1 text-xs text-zinc-500">Compatibles con Phantom, Solflare y solo lectura.</p>
          </div>

          <div>
            <span className="text-[11px] uppercase tracking-wider text-zinc-500">Red y custodia</span>
            <div className="mt-1.5 flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-gold" />
              <span className="text-sm font-semibold text-white">{clusterLabel}</span>
            </div>
            <p className="mt-1 text-xs text-zinc-500">
              ORION no almacena claves privadas ni firma retiros por ti.
            </p>
          </div>
        </div>

        {/* Wallets vinculadas */}
        <section className="space-y-4">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Wallets vinculadas
          </h2>
          <WalletConnectPanel
            hideHeader
            openTrigger={openTrigger}
            onSummaryChange={setSummary}
          />
        </section>
      </div>
    </PlanGate>
  );
}
