"use client";

import LucyChat from "@/components/LucyChat";
import ModuleGate from "@/components/ModuleGate";
import PlanGate from "@/components/PlanGate";

export default function LucyPage() {
  return (
    <ModuleGate moduleId="lucy">
      <PlanGate capability="lucy_chat">
        <div className="flex h-[calc(100dvh-2.5rem)] w-full min-w-0 flex-col overflow-hidden text-white">
          <LucyChat />
        </div>
      </PlanGate>
    </ModuleGate>
  );
}
