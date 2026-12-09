"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, type PlanRequestRow } from "@/lib/api";
import { displayName, getUser } from "@/lib/auth";
import { hasCapability, PLAN_BLURBS, PLAN_LABELS, type UserPlan, userPlan } from "@/lib/plans";
import { isStaff, isSuperAdmin } from "@/lib/roles";
import { toast } from "@/lib/toast";
import { ModuleGlyph } from "@/components/ModuleGlyph";

const CAPABILITY_LIST: Array<{
  id:
    | "market"
    | "indicators_editor"
    | "lucy_chat"
    | "lucy_signals"
    | "broker_accounts"
    | "manual_orders"
    | "strategies_auto"
    | "jupiter_execute";
  label: string;
}> = [
  { id: "market", label: "Terminal de mercado en vivo" },
  { id: "indicators_editor", label: "Editor de indicadores personalizados" },
  { id: "lucy_chat", label: "Asistente Lucy IA" },
  { id: "lucy_signals", label: "Señales cuantitativas de Lucy IA" },
  { id: "broker_accounts", label: "Conexiones a brokers y wallets" },
  { id: "manual_orders", label: "Órdenes manuales y Webhooks TradingView" },
  { id: "strategies_auto", label: "Puente de trading automático 24/7" },
  { id: "jupiter_execute", label: "Ejecución On-Chain Jupiter (Solana)" },
];

export default function SuscripcionPage() {
  const user = getUser();
  const staff = isStaff(user);
  const superAdmin = isSuperAdmin(user);
  const currentPlan = staff ? null : userPlan(user);
  const hasAuto247 = hasCapability(user, "strategies_auto");

  const [stripeOn, setStripeOn] = useState(false);
  const [myRequests, setMyRequests] = useState<PlanRequestRow[]>([]);
  const [adminRequests, setAdminRequests] = useState<PlanRequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [approvingId, setApprovingId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    const [statusRes, mineRes, adminRes] = await Promise.all([
      api.billing.status(),
      api.billing.mine(),
      staff ? api.admin.planRequests() : Promise.resolve({ success: true, data: [] as PlanRequestRow[] }),
    ]);

    if (statusRes.success && statusRes.data) {
      setStripeOn(Boolean(statusRes.data.stripeConfigured));
    }
    if (mineRes.success && Array.isArray(mineRes.data)) {
      setMyRequests(mineRes.data);
    }
    if (staff && adminRes.success && Array.isArray(adminRes.data)) {
      setAdminRequests(adminRes.data);
    }
    setLoading(false);
  }, [staff]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function approveRequest(req: PlanRequestRow) {
    setApprovingId(req.id);
    const res = await api.admin.fulfillPlanRequest(req.id);
    if (res.success) {
      toast.success(res.message || "Suscripción aprobada y plan activado");
      await loadData();
    } else {
      toast.error(res.error || "No se pudo aprobar la solicitud");
    }
    setApprovingId(null);
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl min-w-0 flex-col gap-10 text-white">
      {/* Encabezado limpio */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">Suscripción</h1>
          <p className="mt-1 text-xs text-zinc-400">
            {displayName(user)} · {staff ? (superAdmin ? "Superadmin" : "Administrador") : "Cuenta de usuario"}
          </p>
        </div>

        <Link
          href="/planes"
          className="inline-flex items-center gap-2 rounded-xl bg-gold px-4 py-2 text-xs font-bold text-black transition hover:bg-gold-light"
        >
          <ModuleGlyph id="diamond" className="h-3.5 w-3.5" />
          {staff ? "Ver catálogo de planes" : "Cambiar plan"}
        </Link>
      </div>

      {/* Resumen de estado (sin contenedores pesados, solo líneas finas) */}
      <div className="grid gap-6 border-y border-white/10 py-6 sm:grid-cols-3">
        <div>
          <span className="text-[11px] uppercase tracking-wider text-zinc-500">Plan actual</span>
          <div className="mt-1.5 flex items-center gap-2">
            <span className="text-xl font-bold text-white">
              {staff ? "Staff · Acceso total" : currentPlan ? PLAN_LABELS[currentPlan] : "Gratis"}
            </span>
          </div>
          {!staff && currentPlan && (
            <p className="mt-1 text-xs text-zinc-500">{PLAN_BLURBS[currentPlan]}</p>
          )}
        </div>

        <div>
          <span className="text-[11px] uppercase tracking-wider text-zinc-500">Puente automático 24/7</span>
          <div className="mt-1.5 flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${hasAuto247 ? "bg-emerald-400" : "bg-zinc-600"}`}
            />
            <span className={`text-sm font-semibold ${hasAuto247 ? "text-emerald-400" : "text-zinc-400"}`}>
              {hasAuto247 ? "Habilitado 24/7" : "No incluido en tu plan"}
            </span>
          </div>
          <p className="mt-1 text-xs text-zinc-500">
            {hasAuto247
              ? "Activo de forma continua hasta apagar tu bot o cancelar el plan."
              : "Disponible en el plan Analista para bots y webhooks 24/7."}
          </p>
        </div>

        <div>
          <span className="text-[11px] uppercase tracking-wider text-zinc-500">Método de facturación</span>
          <div className="mt-1.5 flex items-center gap-2">
            <span className={`h-2 w-2 rounded-full ${stripeOn ? "bg-gold" : "bg-zinc-500"}`} />
            <span className="text-sm font-semibold text-white">
              {stripeOn ? "Stripe · Renovación automática" : "Activación por administrador"}
            </span>
          </div>
          <p className="mt-1 text-xs text-zinc-500">
            Al cancelar o vencer una suscripción, los bots activos se detienen automáticamente.
          </p>
        </div>
      </div>

      {/* Accesos incluidos */}
      <section className="space-y-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
          Módulos incluidos en tu cuenta
        </h2>
        <div className="grid gap-x-8 gap-y-2.5 sm:grid-cols-2">
          {CAPABILITY_LIST.map((cap) => {
            const enabled = hasCapability(user, cap.id);
            return (
              <div key={cap.id} className="flex items-center gap-2.5 text-sm">
                <span
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
                    enabled ? "bg-emerald-500/15 text-emerald-400" : "bg-white/[0.05] text-zinc-600"
                  }`}
                >
                  <ModuleGlyph id="check" className="h-2.5 w-2.5" />
                </span>
                <span className={enabled ? "text-zinc-200" : "text-zinc-600"}>{cap.label}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Sección exclusiva Admin / Superadmin: solicitudes de suscripción pendientes */}
      {staff && (
        <section className="space-y-4 border-t border-white/10 pt-8">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-gold">
              Solicitudes de suscripción pendientes ({adminRequests.length})
            </h2>
            <Link href="/admin" className="text-xs text-zinc-400 transition hover:text-white">
              Gestionar usuarios en Admin →
            </Link>
          </div>

          {loading ? (
            <p className="text-xs text-zinc-500">Cargando solicitudes...</p>
          ) : adminRequests.length === 0 ? (
            <p className="text-xs text-zinc-500">No hay solicitudes pendientes por aprobar.</p>
          ) : (
            <div className="divide-y divide-white/[0.07] border-t border-white/[0.07]">
              {adminRequests.map((req) => {
                const targetLabel =
                  PLAN_LABELS[req.requestedPlan as UserPlan] || req.requestedPlan;
                const prevLabel =
                  req.user?.plan && PLAN_LABELS[req.user.plan as UserPlan]
                    ? PLAN_LABELS[req.user.plan as UserPlan]
                    : "Gratis";
                return (
                  <div
                    key={req.id}
                    className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="font-semibold text-white">
                          {req.user?.username || `Usuario #${req.userId}`}
                        </span>
                        <span className="text-xs text-zinc-500">{req.user?.email}</span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                        <span>{prevLabel}</span>
                        <span className="text-zinc-600">→</span>
                        <span className="font-semibold text-gold">{targetLabel}</span>
                        {req.note && <span className="text-zinc-500">· {req.note}</span>}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={approvingId === req.id}
                      onClick={() => void approveRequest(req)}
                      className="shrink-0 rounded-xl bg-gold px-3.5 py-1.5 text-xs font-bold text-black transition hover:bg-gold-light disabled:opacity-40"
                    >
                      {approvingId === req.id ? "Activando..." : "Aprobar y activar"}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Historial de solicitudes del propio usuario */}
      {!staff && (
        <section className="space-y-4 border-t border-white/10 pt-8">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Historial de suscripción
          </h2>

          {loading ? (
            <p className="text-xs text-zinc-500">Cargando historial...</p>
          ) : myRequests.length === 0 ? (
            <p className="text-xs text-zinc-500">
              Aún no tienes solicitudes ni renovaciones registradas.{" "}
              <Link href="/planes" className="text-gold hover:underline">
                Explorar planes
              </Link>
            </p>
          ) : (
            <div className="divide-y divide-white/[0.07] border-t border-white/[0.07]">
              {myRequests.map((req) => {
                const label = PLAN_LABELS[req.requestedPlan as UserPlan] || req.requestedPlan;
                const statusText =
                  req.status === "fulfilled"
                    ? "Activado"
                    : req.status === "pending"
                      ? "Pendiente"
                      : "Cancelado";
                const statusClass =
                  req.status === "fulfilled"
                    ? "text-emerald-400"
                    : req.status === "pending"
                      ? "text-gold"
                      : "text-zinc-500";
                return (
                  <div key={req.id} className="flex items-center justify-between gap-4 py-3 text-xs">
                    <div>
                      <span className="font-semibold text-white">Plan {label}</span>
                      {req.createdAt && (
                        <span className="ml-3 text-zinc-500">
                          {new Date(req.createdAt).toLocaleDateString("es")}
                        </span>
                      )}
                    </div>
                    <span className={`font-semibold ${statusClass}`}>{statusText}</span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
