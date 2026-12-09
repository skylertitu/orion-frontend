"use client";

import BrokerAccountsPanel from "@/components/BrokerAccountsPanel";
import WalletConnectPanel from "@/components/WalletConnectPanel";
import ModuleGate from "@/components/ModuleGate";
import PlanGate from "@/components/PlanGate";

export default function CuentasPage() {
  return (
    <ModuleGate moduleId="accounts">
      <div className="mx-auto flex w-full max-w-6xl min-w-0 flex-col space-y-8 text-white">
        <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">Conexiones</h1>

        <BrokerAccountsPanel />

        <PlanGate capability="wallets">
          <div className="border-t border-white/10 pt-6">
            <WalletConnectPanel />
          </div>
        </PlanGate>
      </div>
    </ModuleGate>
  );
}
