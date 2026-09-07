"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { getUser } from "@/lib/auth";
import { toast } from "@/lib/toast";
import { api, AdminUser, AdminStats, type PlanRequestRow } from "@/lib/api";
import { PLAN_LABELS, USER_PLANS, userPlan } from "@/lib/plans";
import { isStaff, roleLabel } from "@/lib/roles";

export default function AdminPage() {
  const router = useRouter();
  const user = getUser();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [requests, setRequests] = useState<PlanRequestRow[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isStaff(user)) router.replace("/mercado");
  }, [user, router]);

  const loadStats = useCallback(async () => {
    const res = await api.admin.stats();
    if (res.success && res.data) setStats(res.data);
  }, []);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    const res = await api.admin.users({ page: 1, limit: 50, search: search.trim() || undefined });
    if (res.success && res.data) setUsers(res.data.users);
    setLoading(false);
  }, [search]);

  const loadRequests = useCallback(async () => {
    const res = await api.admin.planRequests();
    if (res.success && res.data) setRequests(res.data);
  }, []);

  useEffect(() => {
    void loadStats();
    void loadRequests();
  }, [loadStats, loadRequests]);

  useEffect(() => {
    const t = setTimeout(loadUsers, search ? 280 : 0);
    return () => clearTimeout(t);
  }, [loadUsers, search]);

  async function handlePlan(u: AdminUser, plan: "free" | "builder" | "signals" | "analyst") {
    const res = await api.admin.setPlan(u.id, plan);
    toast[res.success ? "success" : "error"](
      res.success ? `${u.username} → ${PLAN_LABELS[plan]}` : res.error || "Error"
    );
    void loadUsers();
  }

  async function fulfill(req: PlanRequestRow) {
    const res = await api.admin.fulfillPlanRequest(req.id);
    if (res.success) {
      toast.success(res.message || "Plan activado");
      void loadRequests();
      void loadUsers();
    } else {
      toast.error(res.error || "No se pudo activar");
    }
  }

  if (!isStaff(user)) return null;

  return (
    <div className="flex w-full min-w-0 flex-col gap-6 text-white">
      <div className="border-b border-white/10 pb-4">
        <h1 className="text-2xl font-semibold tracking-tight text-white">Administración</h1>
        <p className="mt-1 text-sm text-white/40">
          Secciones de pago: Gratis, Indicadores, Señales y Analista. Lucy chat es gratis con cupo;
          trading con Lucy pide Señales o Analista.
        </p>
      </div>

      {stats && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            [stats.totalUsers, "Usuarios"],
            [stats.totalTrades, "Trades"],
            [stats.adminUsers, "Staff"],
            [stats.totalStrategies, "Estrategias"],
          ].map(([value, label]) => (
            <div key={String(label)} className="border-b border-white/10 pb-3">
              <div className="text-2xl font-semibold text-white">{value}</div>
              <div className="mt-0.5 text-[11px] uppercase tracking-wider text-white/40">{label}</div>
            </div>
          ))}
        </div>
      )}

      {requests.length > 0 && (
        <section className="border-t border-white/10 pt-6">
          <h2 className="mb-3 text-[13px] text-white/50">
            Solicitudes de plan ({requests.length})
          </h2>
          <ul className="divide-y divide-white/[0.06]">
            {requests.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="text-sm text-white">
                    {r.user?.username || `#${r.userId}`} →{" "}
                    {PLAN_LABELS[r.requestedPlan as keyof typeof PLAN_LABELS] || r.requestedPlan}
                  </p>
                  <p className="text-[12px] text-white/35">{r.user?.email}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void fulfill(r)}
                  className="text-[13px] text-gold hover:text-gold-light"
                >
                  Activar
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="border-t border-white/10 pt-6">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-[13px] text-white/50">Usuarios y planes</h2>
          <input
            type="search"
            name="orion-admin-filter"
            autoComplete="off"
            placeholder="Buscar..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full appearance-none border-b border-white/15 bg-transparent py-2 text-sm text-white outline-none focus:border-gold sm:max-w-xs [color-scheme:dark]"
          />
        </div>

        {loading ? (
          <p className="py-8 text-sm text-white/35">Cargando...</p>
        ) : users.length === 0 ? (
          <p className="py-8 text-sm text-white/35">Sin usuarios</p>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {users.map((u) => (
              <div key={u.id} className="flex flex-wrap items-center gap-3 py-3.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gold/15 text-[11px] font-black text-gold">
                  {u.username.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm text-white">
                    {u.username}
                    {u.blocked ? (
                      <span className="ml-2 text-[10px] uppercase text-red-400">bloqueado</span>
                    ) : null}
                  </div>
                  <div className="truncate text-xs text-white/35">{u.email}</div>
                </div>
                <span className="text-[10px] uppercase tracking-wider text-white/40">
                  {roleLabel(u.role)}
                </span>
                {isStaff(u) ? (
                  <span className="text-xs text-white/35">desk</span>
                ) : (
                  <select
                    value={userPlan(u) || "free"}
                    onChange={(e) =>
                      void handlePlan(u, e.target.value as "free" | "builder" | "signals" | "analyst")
                    }
                    className="appearance-none border-b border-white/15 bg-transparent py-1.5 text-xs text-white outline-none focus:border-gold [color-scheme:dark]"
                  >
                    {USER_PLANS.map((plan) => (
                      <option key={plan} value={plan}>
                        {PLAN_LABELS[plan]}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
