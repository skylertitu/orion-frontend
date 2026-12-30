import { ApiResponse, request } from "./client";

export type IntegrationEventType =
  | "trade.opened"
  | "trade.closed"
  | "trade.failed"
  | "signal.detected"
  | "risk.alert"
  | "custom";

export interface IntegrationCredentialField {
  key: string;
  label: string;
  type: "text" | "secret" | "url" | "select";
  required?: boolean;
  placeholder?: string;
  description?: string;
  options?: Array<{ value: string; label: string }>;
}

export interface IntegrationStatus {
  configured: boolean;
  enabled: boolean;
  ready: boolean;
  mode: string;
  missingFields: string[];
}

export interface IntegrationPublicView {
  id: string;
  name: string;
  category: "social" | "messaging" | "signals" | "broker" | "ai";
  description: string;
  capabilities: {
    outbound: boolean;
    inboundWebhook: boolean;
    signals: boolean;
    alerts: boolean;
  };
  credentialFields: IntegrationCredentialField[];
  supportedEvents: IntegrationEventType[];
  status: IntegrationStatus;
  config: {
    enabled: boolean;
    events: IntegrationEventType[];
    credentials: Record<string, string>;
    settings: Record<string, unknown>;
    updatedAt: string | null;
  };
}

export const integrationsApi = {
  list: () => request<IntegrationPublicView[]>("/integrations"),

  get: (providerId: string) =>
    request<IntegrationPublicView>(`/integrations/${encodeURIComponent(providerId)}`),

  saveConfig: (
    providerId: string,
    body: {
      enabled?: boolean;
      events?: IntegrationEventType[];
      credentials?: Record<string, string | null | undefined>;
      settings?: Record<string, unknown>;
    }
  ): Promise<ApiResponse<IntegrationPublicView>> =>
    request<IntegrationPublicView>(`/integrations/${encodeURIComponent(providerId)}/config`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),

  disconnect: (providerId: string) =>
    request<IntegrationPublicView>(`/integrations/${encodeURIComponent(providerId)}/config`, {
      method: "DELETE",
    }),

  test: (providerId: string) =>
    request<{ ok: boolean; message: string; mode?: string; details?: Record<string, unknown> }>(
      `/integrations/${encodeURIComponent(providerId)}/test`,
      { method: "POST" }
    ),

  send: (
    providerId: string,
    body: { title?: string; message: string; symbol?: string }
  ) =>
    request<{ success: boolean; providerId: string; mode?: string; error?: string }>(
      `/integrations/${encodeURIComponent(providerId)}/send`,
      {
        method: "POST",
        body: JSON.stringify(body),
      }
    ),
};
