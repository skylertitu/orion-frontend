"use client";

import { useEffect, useState } from "react";
import LucySignalsPanel from "@/components/LucySignalsPanel";
import { api } from "@/lib/api";
import ModuleGate from "@/components/ModuleGate";
import PlanGate from "@/components/PlanGate";

export default function SenalesPage() {
  const [pending, setPending] = useState(true);
  const [reason, setReason] = useState("Comprobando el feed de señales...");

  useEffect(() => {
    async function check() {
      const res = await api.lucy.health();
      const data = res.data;
      const isPending = Boolean(data?.pending) || data?.alive === false || !res.success;
      setPending(isPending);
      setReason(
        data?.reason ||
          (isPending
            ? "Lucy apagada o sin servicio. En el backend: LUCY_MODE=local."
            : "Conexión con el servicio de señales OK.")
      );
    }
    void check();
  }, []);

  return (
    <ModuleGate moduleId="lucy">
      <PlanGate capability="lucy_signals">
        <div className="flex w-full min-w-0 flex-col gap-6 text-white">
          <div className="border-b border-white/10 pb-4">
            <h1 className="text-2xl font-semibold tracking-tight text-white">Señales</h1>
            <p className="mt-1 text-sm text-white/40">
              Alertas de compra y venta del feed de Lucy. Sin auto-ejecución: tú decides en Operar.
            </p>
            <p className="mt-1 text-xs text-white/30">{reason}</p>
          </div>

          {pending && (
            <div className="border-b border-white/10 pb-4 text-[13px] text-white/45">
              El feed está listo. Cuando haya señales nuevas, aparecen abajo.
            </div>
          )}

          <LucySignalsPanel />
        </div>
      </PlanGate>
    </ModuleGate>
  );
}
