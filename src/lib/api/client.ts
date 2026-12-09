import { clearSession, getToken } from "../auth";

function apiBase(): string {
  const origin = process.env.NEXT_PUBLIC_BACKEND_URL?.replace(/\/$/, "").trim();
  if (origin) return `${origin}/api`;
  return "/api";
}

export const API_BASE = apiBase();

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
}

export async function request<T>(
  endpoint: string,
  options?: RequestInit & { timeoutMs?: number }
): Promise<ApiResponse<T>> {
  const token = getToken();
  const { timeoutMs, ...fetchOptions } = options || {};
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(fetchOptions.headers as Record<string, string>),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs ?? 45000);

  try {
    const res = await fetch(`${API_BASE}${endpoint}`, {
      ...fetchOptions,
      headers,
      signal: controller.signal,
    });

    let data: any;
    try {
      data = await res.json();
    } catch {
      data = {
        success: false,
        error: res.status >= 500 ? "Error interno del servidor" : `Error HTTP ${res.status}`,
      };
    }

    // Manejo centralizado de sesión expirada o revocada (401)
    if (
      res.status === 401 &&
      token &&
      !endpoint.startsWith("/auth/login") &&
      !endpoint.startsWith("/auth/register")
    ) {
      const errMsg = String(data?.error || "").toLowerCase();
      if (
        errMsg.includes("sesi") ||
        errMsg.includes("expirad") ||
        errMsg.includes("revocad") ||
        errMsg.includes("token")
      ) {
        clearSession();
        if (
          typeof window !== "undefined" &&
          window.location.pathname !== "/" &&
          !window.location.pathname.startsWith("/login")
        ) {
          window.location.href = "/?expired=1";
        }
      }
    }

    if (!res.ok && !data.error) {
      data.success = false;
      data.error = "Error de conexión con el servidor";
    }
    return data;
  } catch {
    return { success: false, error: "No se pudo conectar con el servidor" };
  } finally {
    clearTimeout(timeout);
  }
}
