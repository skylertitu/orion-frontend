"use client";

import BrokerAccountsPanel from "@/components/BrokerAccountsPanel";
import ModuleGate from "@/components/ModuleGate";

export default function CuentasPage() {
  return (
    <ModuleGate moduleId="accounts">
      <div className="flex w-full min-w-0 flex-col space-y-8 text-white">
        <div className="flex flex-col gap-1">
          <h1 className="text-3xl font-light tracking-tight text-white sm:text-4xl">Conexiones</h1>
          <p className="text-sm font-light text-zinc-500">
            Vincula tus brokers de ejecución y los canales o comunidades donde Orion envía señales y alertas.
          </p>
        </div>

        <BrokerAccountsPanel />
      </div>
    </ModuleGate>
  );
}
