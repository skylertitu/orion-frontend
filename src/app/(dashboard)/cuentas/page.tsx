"use client";

import BrokerAccountsPanel from "@/components/BrokerAccountsPanel";
import WalletConnectPanel from "@/components/WalletConnectPanel";
import ModuleGate from "@/components/ModuleGate";
import PlanGate from "@/components/PlanGate";

export default function CuentasPage() {
  return (
    <ModuleGate moduleId="accounts">
      <div className="flex w-full min-w-0 flex-col text-white">
        <div className="mb-6 border-b border-white/10 pb-4">
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-gold/80">Private desk</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white">Cuentas</h1>
          <p className="mt-1 max-w-xl text-sm text-white/40">
            Brokers para órdenes manuales y tesorería on-chain en Devnet (Phantom o Solflare).
          </p>
        </div>
        <div className="space-y-10">
          <PlanGate capability="broker_accounts">
            <BrokerAccountsPanel />
          </PlanGate>
          <PlanGate capability="wallets">
            <WalletConnectPanel />
          </PlanGate>
        </div>
      </div>
    </ModuleGate>
  );
}
