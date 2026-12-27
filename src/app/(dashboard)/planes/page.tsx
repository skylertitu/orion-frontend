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
import { ModuleGlyph } from "@/components/ModuleGlyph";

const PLAN_DETAILS: Record<
  UserPlan,
  {
    tag: string;
    highlight?: boolean;
    features: string[];
  }
> = {
  free: {
    tag: "Inicial",
    features: [
      "Terminal de mercados en vivo",
      "Gráfica con herramientas de dibujo",
      "Chat Lucy IA (cupo diario gratuito)",
    ],
  },
  builder: {
    tag: "Análisis técnico",
    features: [
      "Todo lo incluido en Gratis",
      "Librería completa de indicadores",
      "Editor de indicadores personalizados",
    ],
  },
  signals: {
    tag: "Señales IA",
    features: [
      "Feed de señales cuantitativas Lucy IA",
      "Chat con Lucy IA sin límite",
      "Conexión de brokers y wallets Solana",
    ],
  },
  analyst: {
    tag: "Recomendado · 24/7",
    highlight: true,
    features: [
      "Puente de trading automático 24/7",
      "Bots, estrategias y Webhooks TradingView",
      "Órdenes manuales en Binance, Bybit y MT5",
      "Swaps On-Chain con Jupiter + Señales IA",
    ],
  },
};

function PlanesInner() {
  const user = getUser();
  const staff = isStaff(user);
  const search = useSearchParams();
  const current = staff ? null : userPlan(user);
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
    if (staff) {
      toast.info("Tu cuenta staff ya tiene acceso completo. Gestiona planes desde Suscripción.");
      return;
    }
    if (plan === "free") {
      toast.info("El plan Gratis es el inicial.");
      return;
    }
    if (current === plan) {
      toast.info("Ya tienes este plan activo.");
      return;
    }
    if (planRank(plan) < currentRank) {
      toast.info("Para bajar de plan gestiona el cambio desde Suscripción.");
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
        res.message || `Solicitud de “${PLAN_LABELS[plan]}” enviada para activación.`
      );
    } else {
      toast.error(res.error || "No se pudo solicitar el plan");
    }
    setBusy(null);
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl min-w-0 flex-col gap-10 text-white">
      {/* Encabezado minimalista sin contenedores */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">Planes</h1>
          <p className="mt-1 text-xs text-zinc-400">
            {staff
              ? "Cuenta staff con acceso completo a todos los módulos."
              : current
                ? `Plan actual: ${PLAN_LABELS[current]}${
                    requested && requested !== current ? ` · Solicitado: ${PLAN_LABELS[requested]}` : ""
                  }`
                : "Elige el nivel de acceso según tu operativa."}
          </p>
        </div>

        <Link
          href="/suscripcion"
          className="text-xs font-semibold text-gold transition hover:text-gold-light"
        >
          {staff ? "Gestionar suscripciones →" : "Ver mi suscripción →"}
        </Link>
      </div>

      {/* Comparativa limpia en columnas abiertas (sin cajas pesadas ni ruido visual) */}
      <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
        {PLAN_ORDER.map((plan) => {
          const detail = PLAN_DETAILS[plan];
          const isCurrent = current === plan;
          const isRequested = requested === plan && !isCurrent;
          const isUpgrade = planRank(plan) > currentRank;
          const disabled = isCurrent || staff || plan === "free" || busy === plan;

          return (
            <div
              key={plan}
              className={`flex flex-col justify-between border-t-2 pt-5 transition ${
                detail.highlight
                  ? "border-gold"
                  : isCurrent
                    ? "border-emerald-400"
                    : "border-white/12"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wider ${
                      detail.highlight ? "text-gold" : "text-zinc-500"
                    }`}
                  >
                    {detail.tag}
                  </span>
                  {isCurrent && (
                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                      Actual
                    </span>
                  )}
                  {isRequested && (
                    <span className="rounded-full bg-gold/15 px-2 py-0.5 text-[10px] font-semibold text-gold">
                      Pendiente
                    </span>
                  )}
                </div>

                <h2 className="mt-2 text-xl font-bold tracking-tight text-white">
                  {PLAN_LABELS[plan]}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                  {PLAN_BLURBS[plan]}
                </p>

                <ul className="mt-6 space-y-2.5 border-t border-white/[0.07] pt-5">
                  {detail.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2 text-xs text-zinc-300">
                      <ModuleGlyph
                        id="check"
                        className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                          detail.highlight ? "text-gold" : "text-emerald-400/80"
                        }`}
                      />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-8">
                {plan === "free" ? (
                  <div className="py-2.5 text-center text-xs font-medium text-zinc-500">
                    {isCurrent ? "Plan activo" : "Plan base"}
                  </div>
                ) : staff ? (
                  <div className="py-2.5 text-center text-xs font-medium text-zinc-500">
                    Incluido en Staff
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => void requestPlan(plan)}
                    className={`w-full rounded-xl py-2.5 text-xs font-bold transition disabled:opacity-40 ${
                      isCurrent
                        ? "border border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                        : detail.highlight
                          ? "bg-gold text-black hover:bg-gold-light shadow-lg shadow-gold/15"
                          : "border border-white/15 bg-white/[0.05] text-white hover:border-gold/40 hover:bg-white/[0.09]"
                    }`}
                  >
                    {busy === plan
                      ? "Procesando..."
                      : isCurrent
                        ? "Plan activo"
                        : isRequested
                          ? "Solicitud enviada"
                          : stripeOn && (isUpgrade || !current)
                            ? "Suscribirme"
                            : "Solicitar plan"}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Nota breve al pie (sin variables técnicas expuestas) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-5 text-xs text-zinc-500">
        <span>
          {stripeOn
            ? "Pagos seguros con Stripe. Si cancelas tu plan, los bots 24/7 se detienen automáticamente."
            : "Las solicitudes de cambio de plan son activadas por un administrador desde Suscripción."}
        </span>
        <Link href="/perfil" className="text-zinc-400 transition hover:text-white">
          Volver al perfil
        </Link>
      </div>
    </div>
  );
}

export default function PlanesPage() {
  return (
    <Suspense
      fallback={<div className="py-10 text-sm text-white/40">Cargando planes…</div>}
    >
      <PlanesInner />
    </Suspense>
  );
}
