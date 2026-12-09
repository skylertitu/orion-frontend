"use client";

import BrokerAccountsPanel from "@/components/BrokerAccountsPanel";
import WalletConnectPanel from "@/components/WalletConnectPanel";
import ModuleGate from "@/components/ModuleGate";
import PlanGate from "@/components/PlanGate";

export default function CuentasPage() {
  return (
    <ModuleGate moduleId="accounts">
      <div className="flex w-full min-w-0 flex-col text-white max-w-7xl mx-auto space-y-8">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-gold">Hub de Integraciones</span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">Conexiones</h1>
          <p className="mt-1 max-w-2xl text-xs sm:text-sm text-zinc-400">
            Vincula tus cuentas de MetaTrader 5, exchanges de criptomonedas y alertas automatizadas de TradingView desde un único panel centralizado.
          </p>
        </div>

        <BrokerAccountsPanel />

        <PlanGate capability="wallets">
          <div className="pt-4 border-t border-zinc-800/80">
            <WalletConnectPanel />
          </div>
        </PlanGate>
      </div>
    </ModuleGate>
  );
}
