import { request } from "./client";
import type {
  AdminStats,
  AdminUser,
  AdminUsersData,
  JupiterStatus,
  PlanRequestRow,
  RiskLimits,
  SystemOverview,
} from "./types";

export const billingApi = {
  status: () =>
    request<{
      stripeConfigured: boolean;
      prices: { builder: boolean; signals: boolean; analyst: boolean };
      message: string;
    }>("/billing/status"),
  mine: () => request<PlanRequestRow[]>("/billing/requests/mine"),
  request: (plan: "builder" | "signals" | "analyst", note?: string) =>
    request<{ id: number; plan: string; label: string; status: string }>("/billing/requests", {
      method: "POST",
      body: JSON.stringify({ plan, note }),
    }),
  checkout: (plan: "builder" | "signals" | "analyst") =>
    request<{
      mode: "stripe" | "interest";
      url?: string;
      sessionId?: string;
      plan: string;
      id?: number;
      label?: string;
    }>("/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ plan }),
    }),
  confirm: (sessionId: string) =>
    request<{ applied: boolean; plan?: string; sessionId: string }>("/billing/confirm", {
      method: "POST",
      body: JSON.stringify({ sessionId }),
    }),
};

export const adminApi = {
  stats: () => request<AdminStats>("/admin/stats"),
  users: (params?: { page?: number; limit?: number; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.page) qs.set("page", String(params.page));
    if (params?.limit) qs.set("limit", String(params.limit));
    if (params?.search) qs.set("search", params.search);
    return request<AdminUsersData>(`/admin/users?${qs}`);
  },
  getUser: (id: number) => request<AdminUser>(`/admin/users/${id}`),
  updateUser: (id: number, data: Partial<AdminUser & { password: string }>) =>
    request<AdminUser>(`/admin/users/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  deleteUser: (id: number) =>
    request(`/admin/users/${id}`, { method: "DELETE" }),
  promote: (id: number) =>
    request(`/admin/users/${id}/promote`, { method: "POST" }),
  demote: (id: number) =>
    request(`/admin/users/${id}/demote`, { method: "POST" }),
  setPlan: (id: number, plan: "free" | "builder" | "signals" | "analyst") =>
    request(`/admin/users/${id}/plan`, {
      method: "POST",
      body: JSON.stringify({ plan }),
    }),
  planRequests: () => request<PlanRequestRow[]>("/admin/plan-requests"),
  fulfillPlanRequest: (id: number) =>
    request<{ requestId: number; userId: number; plan: string }>(
      `/admin/plan-requests/${id}/fulfill`,
      { method: "POST" }
    ),
  system: () => request<SystemOverview>("/admin/system", { timeoutMs: 25000 }),
  toggleModule: (id: string, enabled: boolean, note?: string) =>
    request<SystemOverview>(`/admin/system/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ enabled, note }),
    }),
  saveRisk: (limits: RiskLimits) =>
    request<SystemOverview>("/admin/risk", {
      method: "PATCH",
      body: JSON.stringify(limits),
    }),
  pauseRisk: (reason?: string) =>
    request<SystemOverview>("/admin/risk/pause", {
      method: "POST",
      body: JSON.stringify({ reason }),
    }),
  resumeRisk: () => request<SystemOverview>("/admin/risk/resume", { method: "POST" }),
  jupiterStatus: () => request<JupiterStatus>("/admin/integrations/jupiter"),
  setJupiterKey: (apiKey: string) =>
    request<JupiterStatus>("/admin/integrations/jupiter", {
      method: "PATCH",
      body: JSON.stringify({ apiKey }),
    }),
};

export const superadminApi = {
  users: (params?: { page?: number; limit?: number; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.page) qs.set("page", String(params.page));
    if (params?.limit) qs.set("limit", String(params.limit));
    if (params?.search) qs.set("search", params.search);
    return request<AdminUsersData>(`/superadmin/users?${qs}`);
  },
  updateUser: (
    id: number,
    data: Partial<AdminUser & { password: string; emailVerified: boolean }>
  ) =>
    request<AdminUser>(`/superadmin/users/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  setRole: (id: number, role: "user" | "admin" | "superadmin") =>
    request<AdminUser>(`/superadmin/users/${id}/role`, {
      method: "POST",
      body: JSON.stringify({ role }),
    }),
  block: (id: number, reason?: string) =>
    request<AdminUser>(`/superadmin/users/${id}/block`, {
      method: "POST",
      body: JSON.stringify({ reason }),
    }),
  unblock: (id: number) =>
    request<AdminUser>(`/superadmin/users/${id}/unblock`, { method: "POST" }),
  deleteUser: (id: number) =>
    request(`/superadmin/users/${id}`, { method: "DELETE" }),
};

export const systemApi = {
  status: () => request<SystemOverview>("/system/status"),
};
