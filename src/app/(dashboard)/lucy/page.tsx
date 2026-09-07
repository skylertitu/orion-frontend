"use client";

import LucyChat from "@/components/LucyChat";
import ModuleGate from "@/components/ModuleGate";
import PlanGate from "@/components/PlanGate";
import { LUCY_FREE_DAILY_MESSAGES } from "@/lib/plans";

export default function LucyPage() {
  return (
    <ModuleGate moduleId="lucy">
      <PlanGate capability="lucy_chat">
        <div className="flex w-full min-w-0 flex-col text-white">
          <div className="mb-4 border-b border-white/10 pb-4">
            <h1 className="text-2xl font-semibold tracking-tight text-white">Lucy IA</h1>
            <p className="mt-1 max-w-2xl text-sm text-white/40">
              Chat gratis hasta {LUCY_FREE_DAILY_MESSAGES} mensajes/día. Si pides ayuda para operar
              (comprar, vender, señales de trading), necesitas el plan Señales o Analista.
            </p>
          </div>
          <LucyChat />
        </div>
      </PlanGate>
    </ModuleGate>
  );
}
