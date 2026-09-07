"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { getUser, updateUserInSession } from "@/lib/auth";
import {
  PLAN_BLURBS,
  PLAN_LABELS,
  PLAN_ORDER,
  planRank,
  type UserPlan,
  userPlan,
} from "@/lib/plans";
import { isStaff } from "@/lib/roles";
import { toast } from "@/lib/toast";

function PlanesInner() {
  const user = getUser();
  const search = useSearchParams();
  const current = isStaff(user) ? null : userPlan(user);
  const [busy, setBusy] = useState<UserPlan | null>(null);
  const [stripeOn, setStripeOn] = useState(false);
  const [requested, setRequested] = useState<UserPlan | null>(null);

  const currentRank = useMemo(() => planRank(current), [current]);

  useEffect(() => {
    const checkout = search.get("checkout");
    if (checkout === "success") {
      const sessionId = search.get("session_id") || "";
      toast.success("Pago recibido. Confirmando plan…");
      void (async () => {
        if (sessionId.startsWith("cs_")) {
          const conf = await api.billing.confirm(sessionId);
          if (!conf.success) {
            toast.error(conf.error || "No se pudo confirmar el pago todavía");
          } else if (conf.data?.plan) {
            toast.success(
              `Plan activo: ${PLAN_LABELS[conf.data.plan as UserPlan] || conf.data.plan}`
            );
          }
        }
        const me = await api.auth.getMe();
        if (me.success && me.data) {
          updateUserInSession(me.data);
        }
        // limpia query para no re-confirmar al refrescar
        if (typeof window !== "undefined") {
          const url = new URL(window.location.href);
          url.searchParams.delete("checkout");
          url.searchParams.delete("session_id");
          url.searchParams.delete("plan");
          window.history.replaceState({}, "", url.pathname);
        }
      })();
    } else if (checkout === "cancel") {
      toast.info("Checkout cancelado.");
    }
  }, [search]);

  useEffect(() => {
    void (async () => {
      const [statusRes, mineRes] = await Promise.all([api.billing.status(), api.billing.mine()]);
      if (statusRes.success && statusRes.data) setStripeOn(Boolean(statusRes.data.stripeConfigured));
      if (mineRes.success && mineRes.data) {
        const pending = mineRes.data.find((r) => r.status === "pending");
        if (pending && PLAN_ORDER.includes(pending.requestedPlan as UserPlan)) {
          setRequested(pending.requestedPlan as UserPlan);
        }
      }
    })();
  }, []);

  async function requestPlan(plan: UserPlan) {
    if (isStaff(user)) {
      toast.info("Staff ya tiene acceso completo. Asigna planes desde Admin.");
      return;
    }
    if (plan === "free") {
      toast.info("El plan Gratis es el inicial. Para bajar de plan pide al admin.");
      return;
    }
    if (current === plan) {
      toast.info("Ya estás en este plan.");
      return;
    }
    if (planRank(plan) < currentRank) {
      toast.info("Para bajar de plan pide al administrador.");
      return;
    }

    setBusy(plan);
    const res = await api.billing.checkout(plan);
    if (res.success && res.data?.mode === "stripe" && res.data.url) {
      window.location.href = res.data.url;
      return;
    }
    if (res.success) {
      setRequested(plan);
      toast.success(
        res.message ||
          `Solicitud de “${PLAN_LABELS[plan]}” enviada. Un admin puede activarla ya.`
      );
    } else {
      toast.error(res.error || "No se pudo solicitar el plan");
    }
    setBusy(null);
  }

  return (
    <div className="flex w-full min-w-0 flex-col gap-10 text-white">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-white">Planes</h1>
        <p className="mt-1 max-w-xl text-sm text-white/40">
          {stripeOn
            ? "Paga online con Stripe o pide el plan para que un admin lo active."
            : "Pide el plan aquí. Un administrador lo activa. Stripe se enciende cuando configures las claves."}
        </p>
        {current && (
          <p className="mt-3 text-[13px] text-gold">
            Tu plan actual: {PLAN_LABELS[current]}
            {requested && requested !== current ? ` · Pedido: ${PLAN_LABELS[requested]}` : ""}
          </p>
        )}
        {isStaff(user) && (
          <p className="mt-3 text-[13px] text-white/45">Cuenta staff — acceso completo al desk.</p>
        )}
      </div>

      <ul className="divide-y divide-white/[0.06] border-t border-white/10">
        {PLAN_ORDER.map((plan) => {
          const isCurrent = current === plan;
          const isRequested = requested === plan && !isCurrent;
          const isUpgrade = planRank(plan) > currentRank;
          return (
            <li key={plan} className="flex flex-wrap items-start justify-between gap-4 py-5">
              <div className="min-w-0 max-w-xl">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-sm text-white">{PLAN_LABELS[plan]}</span>
                  {isCurrent && <span className="text-[12px] text-gold">Actual</span>}
                  {isRequested && <span className="text-[12px] text-white/40">Pedido</span>}
                </div>
                <p className="mt-1 text-[13px] text-white/40">{PLAN_BLURBS[plan]}</p>
              </div>
              <button
                type="button"
                disabled={isCurrent || isStaff(user) || plan === "free" || busy === plan}
                onClick={() => void requestPlan(plan)}
                className="shrink-0 text-[13px] text-gold hover:text-gold-light disabled:opacity-35"
              >
                {busy === plan
                  ? "…"
                  : isCurrent
                    ? "Activo"
                    : stripeOn && (isUpgrade || !current)
                      ? "Pagar / pedir"
                      : isUpgrade || !current
                        ? "Quiero este plan"
                        : "Pedir cambio"}
              </button>
            </li>
          );
        })}
      </ul>

      <p className="text-[12px] text-white/30">
        Variables: STRIPE_SECRET_KEY, STRIPE_PRICE_BUILDER, STRIPE_PRICE_SIGNALS, STRIPE_PRICE_ANALYST.
      </p>
      <Link href="/perfil" className="text-[13px] text-white/45 hover:text-white">
        Volver al perfil
      </Link>
    </div>
  );
}

export default function PlanesPage() {
  return (
    <Suspense
      fallback={
        <div className="py-10 text-sm text-white/40">Cargando planes…</div>
      }
    >
      <PlanesInner />
    </Suspense>
  );
}
