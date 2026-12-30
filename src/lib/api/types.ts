import type { User } from "../auth";

export interface AuthData extends User {
  token: string;
}

export interface BrokerStatus {
  id: string;
  label: string;
  connected: boolean;
  enabled: boolean;
  message?: string;
  error?: string;
}

export interface TradeOrderRecord {
  id: number;
  strategyId: number | null;
  brokerAccountId: number | null;
  broker: string;
  symbol: string;
  side: "buy" | "sell";
  quantity: number | null;
  lot: number | null;
  ticket: string | null;
  status: "open" | "closed" | "failed" | "pending";
  entryPrice: number;
  exitPrice: number | null;
  pnlPct: number | null;
  sl: number | null;
  tp: number | null;
  openedAt: string;
  closedAt: string | null;
  closeReason: string | null;
  source: "bot" | "tradingview" | "manual";
  comment: string | null;
  error: string | null;
}

export interface BrokerAccountPublic {
  id: number;
  userId: number;
  brokerId: string;
  accountName: string;
  accountType: string;
  environment: string;
  executionMode?: "demo" | "live";
  externalRef: string | null;
  status: string;
  isPrimary: boolean;
  lastCheckedAt: string | null;
  lastError: string | null;
  meta: Record<string, unknown>;
  hasCredentials: boolean;
  credentialFields: string[];
  createdAt: string;
  updatedAt: string;
}

export interface BrokerAccountCredentialsInput {
  apiKey?: string;
  apiSecret?: string;
  passphrase?: string;
}

export interface CreateBrokerAccountPayload {
  userId: number;
  brokerId: string;
  accountName: string;
  accountType?: string;
  environment?: string;
  externalRef?: string;
  isPrimary?: boolean;
  meta?: Record<string, unknown>;
  credentials?: BrokerAccountCredentialsInput;
}

export interface UpdateBrokerAccountPayload {
  accountName?: string;
  accountType?: string;
  environment?: string;
  externalRef?: string;
  status?: string;
  isPrimary?: boolean;
  meta?: Record<string, unknown>;
  credentials?: BrokerAccountCredentialsInput;
}

export interface BrokerConnectionTestResult {
  connected: boolean;
  status: string;
  message: string;
  account: BrokerAccountPublic;
}

export type StrategyType = "indicator_combination" | "spread_zscore" | "lucy" | "jc_academy" | "thought_tree";

export interface SubStrategyRef {
  strategyId: number;
  name?: string;
  role?: "entry" | "confirm" | "exit";
}

export type JcPresetId =
  | "doble_engano"
  | "el_mananero"
  | "el_despertar"
  | "chocolate_caliente"
  | "el_refuerzo"
  | "las_09"
  | "us100_sweep_fvg"
  | "patron_n"
  | "bloque_ordenes";

export interface JcStrategyParams {
  pipSize?: number;
  slPips?: number;
  slMinPips?: number;
  tpMinPips?: number;
  entryBandPips?: number;
  dailyQuota?: number;
  maxConsecutiveLosses?: number;
  cooldownAfterSlMin?: number;
  h1Filter?: boolean;
  unifiedUs30Floor?: boolean;
  doubleSizeOnConfluence?: boolean;
  spikeMultiplier?: number;
  spikeBodyRatio?: number;
  syntheticDirection?: "auto" | "buy" | "sell";
  ignoreSchedule?: boolean;
}

export interface JcStrategyPreset {
  id: JcPresetId;
  tag: string;
  name: string;
  shortName: string;
  category: "oro" | "indices_us" | "sinteticos";
  categoryLabel: string;
  defaultBroker: "mt5" | "binance" | "bybit";
  defaultSymbol: string;
  compatibleSymbols: string[];
  interval: "1m" | "5m" | "15m";
  defaultQuantity: number;
  scheduleLabel: string;
  exitSummary: string;
  description: string;
  auditFixes: string[];
  defaultParams: Required<
    Pick<
      JcStrategyParams,
      | "pipSize"
      | "slPips"
      | "slMinPips"
      | "tpMinPips"
      | "entryBandPips"
      | "dailyQuota"
      | "maxConsecutiveLosses"
      | "cooldownAfterSlMin"
      | "h1Filter"
      | "unifiedUs30Floor"
      | "doubleSizeOnConfluence"
      | "spikeMultiplier"
      | "spikeBodyRatio"
      | "syntheticDirection"
    >
  >;
}

export interface StrategyConfig {
  type: StrategyType;
  broker: string;
  brokerAccountId?: number;
  symbol: string;
  pairSymbol?: string;
  interval?: string;
  quantity?: number;
  indicators?: Record<string, unknown>;
  entryConditions?: Array<Record<string, unknown>>;
  exitConditions?: Array<Record<string, unknown>>;
  logic?: "AND" | "OR";
  stop_loss_pct?: number;
  take_profit_pct?: number;
  lookback?: number;
  zscore_entry?: number;
  zscore_exit?: number;
  jcPreset?: JcPresetId;
  jcParams?: JcStrategyParams;
  subStrategies?: SubStrategyRef[];
}

export interface BacktestTrade {
  side: "buy" | "sell";
  entryTime: number;
  exitTime: number;
  durationMin?: number;
  entryPrice: number;
  exitPrice: number;
  pnlPct: number;
  reason: string;
}

export interface BacktestResult {
  broker: string;
  symbol: string;
  interval: string;
  candles: number;
  trades: BacktestTrade[];
  winRate: number;
  profitFactor?: number;
  avgDurationMin?: number;
  bestHour?: string | null;
  totalPnlPct: number;
  maxDrawdownPct: number;
  via: "ccxt" | "binance_public" | "mt5_native";
}

export interface StrategyRecord {
  id: number;
  userId: number;
  name: string;
  description: string;
  config: StrategyConfig;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface StrategyLiveEvent {
  ts: string;
  kind: "scan" | "signal" | "risk" | "order" | "error";
  message: string;
  action?: string;
  price?: number;
}

export interface StrategyLiveStatus {
  worker: {
    running: boolean;
    cycleCount: number;
    lastCycleAt: string | null;
    cycleSeconds: number;
    paperTradingForced: boolean;
    allowTestnetExecution: boolean;
  };
  strategy: {
    id: number;
    name: string;
    isActive: boolean;
    broker: string;
    symbol: string;
    interval: string;
    quantity: number;
    estimatedNotionalUsd: number | null;
  };
  brokerAccount: {
    id: number;
    connected: boolean;
    accountName: string;
    environment: string;
    executionMode: "demo" | "live";
    willExecuteOnBroker: boolean;
    externalRef: string | null;
    server: string;
    balance: number | null;
    equity: number | null;
    currency: string;
    tradeAllowed: boolean;
  } | null;
  risk: {
    maxOrderUsd: number;
    maxOpenPositions: number;
    maxDailyLossUsd: number;
    pausedByRisk: boolean;
    pauseReason: string | null;
    lastRejectReason: string | null;
    wouldBlockCurrentSize: boolean;
  } | null;
  livePrice: number | null;
  inPosition: boolean;
  telemetry: {
    lastEvalAt: string | null;
    lastAction: string;
    lastReason: string;
    lastPrice: number | null;
    lastConfidence: number | null;
    blockedByRisk: string | null;
    recentEvents: StrategyLiveEvent[];
  };
  openPositions: Array<{
    ticket: string;
    symbol: string;
    side: "buy" | "sell";
    volume: number;
    openPrice: number;
    currentPrice: number;
    profit: number;
    sl: number | null;
    tp: number | null;
    comment: string;
  }>;
  recentTrades: Array<{
    id: number;
    ticket: string | null;
    symbol: string;
    side: "buy" | "sell";
    quantity: number | null;
    status: string;
    entryPrice: number;
    exitPrice: number | null;
    pnlPct: number | null;
    closeReason: string | null;
    openedAt: string | null;
    closedAt: string | null;
  }>;
}

export interface SignalRecord {
  id: number;
  strategyId: number;
  userId: number;
  symbol: string;
  action: string;
  confidence: number;
  reason: string;
  price: number;
  executed: boolean;
  source: string;
  brokerAccountId?: number | null;
  lucyRunId?: string | null;
  decision?: Record<string, unknown> | null;
  createdAt: string;
}

export interface LucyCustomRule {
  id: string;
  title: string;
  content: string;
  enabled: boolean;
}

export interface LucyRiskRules {
  maxRiskPerTradePct: number;
  defaultStopLossPct: number;
  defaultTakeProfitPct: number;
  minConfidence: number;
  allowedTimeframes: string[];
}

export interface LucyIndicatorMetrics {
  rsiPeriod: number;
  rsiOversold: number;
  rsiOverbought: number;
  emaFast: number;
  emaSlow: number;
  smaPeriod: number;
  macdFast: number;
  macdSlow: number;
  macdSignal: number;
  bbPeriod: number;
  bbStdDev: number;
}

export interface LucyDirectivesConfig {
  systemPrompt: string;
  riskRules: LucyRiskRules;
  metrics: LucyIndicatorMetrics;
  customRules: LucyCustomRule[];
  updatedAt: string | null;
  updatedBy: number | null;
}

export interface LucyTechnicalMetrics {
  price: number;
  changePct: number;
  rsi: number | null;
  emaFast: number | null;
  emaSlow: number | null;
  sma: number | null;
  macd: { macd: number; signal: number; histogram: number } | null;
  bollinger: { upper: number; middle: number; lower: number } | null;
  volumeRatio: number | null;
  suggestedStopLoss: number | null;
  suggestedTakeProfit: number | null;
}

export interface LucySignal {
  symbol: string;
  action: "buy" | "sell" | "hold";
  confidence: number;
  timestamp: string;
  indicators: Record<string, unknown>;
}

export interface LucyAnalysis {
  success: boolean;
  mode?: "local" | "remote";
  symbol?: string;
  interval?: string;
  signals: LucySignal[];
  patterns: string[];
  support: number;
  resistance: number;
  trend: "bullish" | "bearish" | "neutral";
  summary?: string;
  metrics?: LucyTechnicalMetrics;
  appliedDirectives?: {
    activeRules: string[];
    defaultStopLossPct: number;
    defaultTakeProfitPct: number;
    minConfidence: number;
  };
}

export interface PlanRequestRow {
  id: number;
  userId: number;
  requestedPlan: string;
  status: string;
  note?: string | null;
  createdAt?: string;
  user?: { id: number; username: string; email: string; plan?: string | null } | null;
}

export interface AdminUser {
  id: number;
  username: string;
  email: string;
  role: "user" | "admin" | "superadmin";
  plan?: "free" | "builder" | "signals" | "analyst" | null;
  balance: number;
  firstName?: string | null;
  lastName?: string | null;
  phone?: string | null;
  country?: string | null;
  language?: string | null;
  timezone?: string | null;
  emailVerified?: boolean;
  blocked?: boolean;
  blockedReason?: string | null;
  blockedAt?: string | null;
  lastLoginAt?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface AdminStats {
  totalUsers: number;
  totalTrades: number;
  totalStrategies: number;
  activeUsers: number;
  adminUsers: number;
}

export interface AdminUsersData {
  users: AdminUser[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    pages: number;
  };
}

export interface ServerIndicator {
  id: number;
  clientId: string;
  name: string;
  source: string;
  sourceHash: string;
  category?: "trend" | "oscillator" | "sessions" | "volume" | "custom";
  enabled: boolean;
  blocked: boolean;
}

export interface PopularIndicator {
  sourceHash: string;
  name: string;
  source: string;
  category?: "trend" | "oscillator" | "sessions" | "volume" | "custom";
  users: number;
  inUse: number;
}

export interface InUseIndicator extends ServerIndicator {
  userId: number;
  username: string;
}

export type SystemModuleHealth = "ok" | "down" | "pending" | "paused";

export interface SystemModuleStatus {
  id: string;
  name: string;
  description: string;
  href?: string;
  enabled: boolean;
  health: SystemModuleHealth;
  label: string;
  error?: string;
  detail?: string;
  note?: string | null;
}

export interface RiskLimits {
  maxDailyLossUsd: number;
  maxOrderUsd: number;
  maxOpenPositions: number;
  maxErrorStreak: number;
}

export interface RiskSnapshot {
  limits: RiskLimits;
  pausedByRisk: boolean;
  pauseReason: string | null;
  errorStreak: number;
  dailyPnlUsd: number;
  openPositions: number;
  lastReject: {
    at: string;
    reason: string;
    symbol?: string;
    strategyId?: number;
  } | null;
  updatedBy: number | null;
  updatedAt: string | null;
}

export interface SystemOverview {
  modules: SystemModuleStatus[];
  worker?: {
    running?: boolean;
    cycleCount?: number;
    lastCycleAt?: string | null;
    wsConnected?: boolean;
    errors?: string[];
    openPositions?: number;
    activeStrategies?: number;
  } | null;
  brokers?: Array<{
    id: string;
    label: string;
    connected: boolean;
    enabled: boolean;
    message?: string;
    error?: string;
  }>;
  extras?: {
    database: boolean;
    firebaseAdmin: boolean;
    firebaseAuth: boolean;
  };
  risk?: RiskSnapshot | null;
}

export interface JupiterStatus {
  connected: boolean;
  hasKey: boolean;
  keySource: "env" | "database" | "none";
  keyHint: string | null;
  error?: string;
  sample?: { symbol: string; usdPrice: number };
  solana?: {
    cluster: string;
    executionMode: string;
    rpcOk: boolean;
    rpcHost: string;
    error?: string;
  };
}

export interface JupiterPriceRow {
  symbol: string;
  name: string;
  mint: string;
  usdPrice: number | null;
  change24h: number | null;
  liquidity: number | null;
  decimals: number;
}

export interface JupiterQuote {
  input: { symbol: string; name: string; mint: string; decimals: number };
  output: { symbol: string; name: string; mint: string; decimals: number };
  inAmount: string;
  outAmount: string;
  inUi: number;
  outUi: number;
  price: number;
  priceImpactPct: number | null;
  routePlanCount: number;
}

export interface JupiterOrder extends JupiterQuote {
  requestId: string;
  transaction: string;
  router?: string;
  taker: string;
}

export interface JupiterExecuteResult {
  status: "Success" | "Failed";
  signature?: string;
  error?: string;
  solscanUrl?: string;
  simulated?: boolean;
  cluster?: string;
  executionMode?: string;
}

export interface WalletPublic {
  id: number;
  address: string;
  label: string | null;
  isPrimary: boolean;
  verified?: boolean;
  source?: string;
}

export interface WalletNoncePayload {
  nonce: string;
  issuedAt: string;
  expiresAt: string;
  chain: "solana";
  address: string;
  message: string;
  cluster?: string;
  executionMode?: string;
}

export interface SolanaNetworkStatus {
  cluster: string;
  executionMode: "demo" | "live" | string;
  rpcHost: string;
  faucetUrl: string | null;
  phantomHint: string;
}

export interface SplTokenBalance {
  mint: string;
  symbol: string;
  name: string;
  initials: string;
  decimals: number;
  amount: string;
  uiAmount: number;
}

export interface SolanaBalance {
  address: string;
  cluster: string;
  executionMode?: string;
  lamports: number;
  sol: number;
  explorerUrl?: string;
  signature?: string;
  faucetUrl?: string;
  tokens?: SplTokenBalance[];
}

export interface WalletTransferPublic {
  id: number;
  type: string;
  asset: string;
  amount: number;
  status: string;
  txHash: string | null;
  note: string | null;
  createdAt: string;
}
