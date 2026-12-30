import { request } from "./client";
import type {
  BacktestResult,
  BrokerAccountPublic,
  BrokerConnectionTestResult,
  BrokerStatus,
  CreateBrokerAccountPayload,
  SignalRecord,
  StrategyLiveStatus,
  StrategyRecord,
  TradeOrderRecord,
  UpdateBrokerAccountPayload,
} from "./types";

export const engineApi = {
  brokers: () => request<BrokerStatus[]>("/engine/brokers"),
  price: (broker: string, symbol: string) =>
    request<{ broker: string; symbol: string; price: number }>(
      `/engine/price?broker=${broker}&symbol=${symbol}`
    ),
  order: (data: {
    broker: string;
    symbol: string;
    side: "buy" | "sell";
    quantity?: number;
    lot?: number;
    sl?: number;
    tp?: number;
    comment?: string;
    brokerAccountId?: number;
  }) =>
    request<any>("/engine/order", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  positions: (broker?: string, brokerAccountId?: number) => {
    const qs = new URLSearchParams();
    if (broker) qs.set("broker", broker);
    if (brokerAccountId) qs.set("brokerAccountId", String(brokerAccountId));
    const query = qs.toString();
    return request<any[]>(`/engine/positions${query ? `?${query}` : ""}`);
  },
  trades: (params?: { limit?: number; status?: "all" | "open" | "closed" | "failed" }) => {
    const qs = new URLSearchParams();
    if (params?.limit) qs.set("limit", String(params.limit));
    if (params?.status) qs.set("status", params.status);
    const query = qs.toString();
    return request<TradeOrderRecord[]>(`/engine/trades${query ? `?${query}` : ""}`);
  },
  closePosition: (broker: string, ticket: string | number) =>
    request<any>(`/engine/positions/${broker}/${ticket}`, {
      method: "DELETE",
    }),
  closeAllPositions: (broker?: string, brokerAccountId?: number) =>
    request<{ total: number; closed: number; failed: number; results: any[] }>(
      "/engine/positions/close-all",
      {
        method: "POST",
        body: JSON.stringify({ broker, brokerAccountId }),
      }
    ),
  modifyPosition: (
    broker: string,
    ticket: string | number,
    data: { sl?: number | null; tp?: number | null; brokerAccountId?: number }
  ) =>
    request<any>(`/engine/positions/${broker}/${ticket}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  mt5Status: () =>
    request<{
      enabled: boolean;
      connected: boolean;
      pushPort: number;
      pullPort: number;
      host: string;
      message: string;
    }>("/engine/mt5/status"),
};

export const strategiesApi = {
  list: () => request<StrategyRecord[]>("/strategies"),
  get: (id: number) => request<StrategyRecord>(`/strategies/${id}`),
  live: (id: number) => request<StrategyLiveStatus>(`/strategies/${id}/live`),
  create: (data: {
    userId?: number;
    name: string;
    description: string;
    config: object;
  }) =>
    request<StrategyRecord>("/strategies", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  update: (
    id: number,
    data: {
      name?: string;
      description?: string;
      config?: object;
      isActive?: boolean;
    }
  ) =>
    request<StrategyRecord>(`/strategies/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  toggle: (id: number, userId?: number) =>
    request<StrategyRecord>(`/strategies/${id}/toggle`, {
      method: "PATCH",
      body: JSON.stringify(userId ? { userId } : {}),
    }),
  remove: (id: number) =>
    request(`/strategies/${id}`, {
      method: "DELETE",
    }),
  backtest: (data: {
    broker?: "binance" | "bybit" | "mt5";
    symbol: string;
    interval?: string;
    limit?: number;
    config: Record<string, unknown>;
  }) =>
    request<BacktestResult>("/research/backtest", {
      method: "POST",
      body: JSON.stringify(data),
    }),
};

export const mtApi = {
  status: () => request<{ connected: boolean; message: string }>("/mt/status"),
};

export const brokerAccountsApi = {
  list: (userId?: number) =>
    request<BrokerAccountPublic[]>(
      userId != null ? `/broker-accounts/${userId}` : "/broker-accounts"
    ),
  get: (userId: number, id: number) =>
    request<BrokerAccountPublic>(`/broker-accounts/${userId}/${id}`),
  create: (data: CreateBrokerAccountPayload) =>
    request<BrokerAccountPublic>("/broker-accounts", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  update: (userId: number, id: number, data: UpdateBrokerAccountPayload) =>
    request<BrokerAccountPublic>(`/broker-accounts/${userId}/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  delete: (userId: number, id: number) =>
    request(`/broker-accounts/${userId}/${id}`, { method: "DELETE" }),
  test: (userId: number, id: number) =>
    request<BrokerConnectionTestResult>(`/broker-accounts/${userId}/${id}/test`, {
      method: "POST",
    }),
  setPrimary: (userId: number, id: number) =>
    request<BrokerAccountPublic>(`/broker-accounts/${userId}/${id}/set-primary`, {
      method: "POST",
    }),
  setMode: (userId: number, id: number, mode: "demo" | "live") =>
    request<BrokerAccountPublic>(`/broker-accounts/${userId}/${id}/mode`, {
      method: "POST",
      body: JSON.stringify({ mode }),
    }),
};

export const tradingviewApi = {
  getConfig: () =>
    request<{
      token: string;
      webhookUrl: string;
      examples: {
        binance: Record<string, unknown>;
        mt5: Record<string, unknown>;
      };
    }>("/webhook/tradingview/config"),
  regenerate: () =>
    request<{
      token: string;
      webhookUrl: string;
    }>("/webhook/tradingview/regenerate", { method: "POST" }),
};

export const signalsApi = {
  list: (userId: number, params?: { limit?: number; source?: string }) => {
    const qs = new URLSearchParams();
    if (params?.limit) qs.set("limit", String(params.limit));
    if (params?.source) qs.set("source", params.source);
    const q = qs.toString();
    return request<SignalRecord[]>(`/signals/${userId}${q ? `?${q}` : ""}`);
  },
};
