"use client";

import BrokerAccountsPanel from "@/components/BrokerAccountsPanel";
import ModuleGate from "@/components/ModuleGate";

export default function CuentasPage() {
  return (
    <ModuleGate moduleId="accounts">
      <div className="mx-auto flex w-full max-w-6xl min-w-0 flex-col space-y-8 text-white">
        <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">Conexiones</h1>

        <BrokerAccountsPanel />
      </div>
    </ModuleGate>
  );
}
