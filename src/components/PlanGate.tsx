"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { getUser } from "@/lib/auth";
import { PLAN_DENIED, type PlanCapability, hasCapability } from "@/lib/plans";

export default function PlanGate({
  capability,
  anyOf,
  children,
}: {
  capability?: PlanCapability;
  anyOf?: PlanCapability[];
  children: ReactNode;
}) {
  const user = getUser();
  const caps = anyOf?.length ? anyOf : capability ? [capability] : [];
  const ok = caps.some((c) => hasCapability(user, c));
  if (ok) return <>{children}</>;

  const primary = caps[0];
  return (
    <div className="flex min-h-[40vh] flex-col items-center justify-center gap-4 p-6">
      <div className="max-w-md text-center">
        <h1 className="text-lg font-semibold text-white">Esta función no está en tu plan</h1>
        <p className="mt-2 text-sm text-white/45">
          {(primary && PLAN_DENIED[primary]) ||
            "Tu plan no incluye esta sección. Revisa Planes para ver Indicadores, Señales y Analista."}
        </p>
        <Link href="/planes" className="mt-4 inline-block text-[13px] text-gold hover:text-gold-light">
          Ver planes →
        </Link>
      </div>
    </div>
  );
}
