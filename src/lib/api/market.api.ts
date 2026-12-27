import { request } from "./client";
import type {
  InUseIndicator,
  JupiterExecuteResult,
  JupiterOrder,
  JupiterPriceRow,
  JupiterQuote,
  JupiterStatus,
  LucyAnalysis,
  LucyDirectivesConfig,
  PopularIndicator,
  ServerIndicator,
  SolanaBalance,
  SolanaNetworkStatus,
  WalletNoncePayload,
  WalletPublic,
  WalletTransferPublic,
} from "./types";

export const walletsApi = {
  list: () => request<WalletPublic[]>("/wallets"),
  transfers: () => request<WalletTransferPublic[]>("/wallets/transfers"),
  network: () => request<SolanaNetworkStatus>("/wallets/network"),
  balance: (address: string) =>
    request<SolanaBalance>(`/wallets/balance?address=${encodeURIComponent(address)}`),
  airdrop: (address: string, amount = 1) =>
    request<SolanaBalance & { signature?: string; faucetUrl?: string }>("/wallets/airdrop", {
      method: "POST",
      body: JSON.stringify({ address, amount }),
      timeoutMs: 30000,
    }),
  nonce: (address: string) =>
    request<WalletNoncePayload>("/wallets/nonce", {
      method: "POST",
      body: JSON.stringify({ address }),
    }),
  link: (payload: {
    address: string;
    signature: string;
    nonce: string;
    issuedAt: string;
    label?: string;
  }) =>
    request<WalletPublic>("/wallets/link", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  linkManual: (payload: { address: string; label?: string }) =>
    request<WalletPublic>("/wallets/link-manual", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  setPrimary: (id: number) =>
    request<WalletPublic>(`/wallets/${id}/primary`, { method: "POST" }),
  unlink: (id: number) => request(`/wallets/${id}`, { method: "DELETE" }),
};

export const indicatorsApi = {
  mine: () => request<ServerIndicator[]>("/indicators/mine"),
  saveMine: (
    scripts: Array<{ clientId: string; name: string; source: string; enabled: boolean; category?: string }>
  ) =>
    request<ServerIndicator[]>("/indicators/mine", {
      method: "PUT",
      body: JSON.stringify({ scripts }),
    }),
  popular: () => request<PopularIndicator[]>("/indicators/popular"),
  clone: (sourceHash: string) =>
    request<ServerIndicator>("/indicators/clone", {
      method: "POST",
      body: JSON.stringify({ sourceHash }),
    }),
  inUse: () => request<InUseIndicator[]>("/indicators/in-use"),
  block: (sourceHash: string, name: string, source?: string) =>
    request("/indicators/block", {
      method: "POST",
      body: JSON.stringify({ sourceHash, name, source }),
    }),
  unblock: (sourceHash: string) =>
    request("/indicators/unblock", {
      method: "POST",
      body: JSON.stringify({ sourceHash }),
    }),
};

export const lucyApi = {
  health: () =>
    request<{ alive: boolean; pending?: boolean; enabled?: boolean; mode?: string; reason?: string }>(
      "/lucy/health"
    ),
  analyze: (data: {
    symbol: string;
    interval: string;
    data: number[][];
    indicators?: Record<string, unknown>;
    script?: string;
    prompt?: string;
  }) =>
    request<LucyAnalysis>("/lucy/analyze", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  signals: (symbol: string) =>
    request<LucyAnalysis>(`/lucy/signals/${encodeURIComponent(symbol)}`),
  getDirectives: () => request<LucyDirectivesConfig>("/lucy/directives"),
  saveDirectives: (payload: Partial<LucyDirectivesConfig>) =>
    request<LucyDirectivesConfig>("/lucy/directives", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  resetDirectives: () =>
    request<LucyDirectivesConfig>("/lucy/directives/reset", {
      method: "POST",
    }),
};

export const jupiterApi = {
  status: () => request<JupiterStatus>("/jupiter/status"),
  prices: () => request<JupiterPriceRow[]>("/jupiter/prices"),
  quote: (input: string, output: string, amount: number, slippageBps?: number) => {
    const qs = new URLSearchParams({ input, output, amount: String(amount) });
    if (slippageBps != null) qs.set("slippageBps", String(slippageBps));
    return request<JupiterQuote>(`/jupiter/quote?${qs}`);
  },
  order: (input: string, output: string, amount: number, taker: string, slippageBps?: number) => {
    const qs = new URLSearchParams({ input, output, amount: String(amount), taker });
    if (slippageBps != null) qs.set("slippageBps", String(slippageBps));
    return request<JupiterOrder>(`/jupiter/order?${qs}`, { timeoutMs: 20000 });
  },
  execute: (payload: {
    signedTransaction: string;
    requestId: string;
    taker: string;
    input: string;
    output: string;
    amount: number;
    walletLabel?: string;
  }) =>
    request<JupiterExecuteResult>("/jupiter/execute", {
      method: "POST",
      body: JSON.stringify(payload),
      timeoutMs: 50000,
    }),
  simulate: (payload: {
    taker: string;
    input: string;
    output: string;
    amount: number;
    walletLabel?: string;
  }) =>
    request<JupiterExecuteResult>("/jupiter/simulate", {
      method: "POST",
      body: JSON.stringify(payload),
      timeoutMs: 20000,
    }),
};
