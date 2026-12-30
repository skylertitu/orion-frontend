"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type {
  BacktestResult,
  BrokerAccountPublic,
  JcPresetId,
  JcStrategyParams,
  StrategyRecord,
  SubStrategyRef,
} from "@/lib/api";
import {
  defaultSymbolForBroker,
  formatMarketPair,
  getMarketsForBroker,
} from "@/lib/markets";
import { getJcPresetClient } from "@/lib/jcAcademyPresets";
import PlatformLogo from "@/components/PlatformLogo";
import LiveBotMonitorModal from "@/components/LiveBotMonitorModal";
import {
  computeLiveScheduleStatus,
  SESSION_PRESETS,
  TIMEZONE_OPTIONS,
  tzShortLabel,
  type ScheduleTimezoneId,
  type ScheduleWindow,
} from "@/lib/scheduleClock";

export type BlockOperator = "<" | "<=" | ">" | ">=" | "cross_above" | "cross_below";

export type HtfIntervalClient = "15m" | "30m" | "1h" | "4h" | "1d";

export interface RuleBlock {
  id: string;
  zone: "entry" | "entry_short" | "exit";
  indicator:
    | "rsi"
    | "emaFast"
    | "emaSlow"
    | "sma"
    | "macd"
    | "macd_signal"
    | "macd_histogram"
    | "price"
    | "bollinger_upper"
    | "bollinger_middle"
    | "bollinger_lower"
    | "candle_dir"
    | "body_pct"
    | "upper_wick_pct"
    | "lower_wick_pct"
    | "upper_wick_pts"
    | "lower_wick_pts"
    | "candle_range_ratio"
    | "engulfing"
    | "highest_high"
    | "lowest_low"
    | "sweep"
    | "atr"
    | "volume_ratio"
    | "htf_bias";
  operator: BlockOperator;
  targetType: "number" | "indicator";
  numberValue: string;
  compareIndicator:
    | "emaSlow"
    | "emaFast"
    | "sma"
    | "macd_signal"
    | "bollinger_upper"
    | "bollinger_middle"
    | "bollinger_lower"
    | "highest_high"
    | "lowest_low"
    | "atr"
    | "price";
}

export interface IndicatorParams {
  rsiPeriod: string;
  emaFast: string;
  emaSlow: string;
  smaPeriod: string;
  macdFast: string;
  macdSlow: string;
  macdSignal: string;
  bbPeriod: string;
  bbStdDev: string;
  structurePeriod: string;
  atrPeriod: string;
  volumePeriod: string;
  htfInterval: HtfIntervalClient;
}

export interface BuiltBotPayload {
  editingId: number | null;
  name: string;
  description: string;
  broker: string;
  symbol: string;
  interval: string;
  config: Record<string, unknown>;
}

interface StrategyBlockBuilderProps {
  accounts: BrokerAccountPublic[];
  strategies: StrategyRecord[];
  loadingStrategies: boolean;
  saving: boolean;
  backtesting: boolean;
  backtest: BacktestResult | null;
  onClearBacktest: () => void;
  onSave: (payload: BuiltBotPayload) => Promise<StrategyRecord | null>;
  onBacktest: (payload: BuiltBotPayload) => Promise<void>;
  onToggleStrategy: (item: StrategyRecord) => Promise<void>;
  onDeleteStrategy: (item: StrategyRecord) => Promise<void>;
}

type NodePos = { x: number; y: number };

type SelectedNode =
  | { kind: "market" }
  | { kind: "rule"; id: string }
  | { kind: "sub"; strategyId: number }
  | { kind: "schedule" }
  | { kind: "risk" }
  | { kind: "jc_engine" }
  | { kind: "jc_exit" };

const NODE_W = 216;
const NODE_H = 82;

const INTERVALS = ["1m", "5m", "15m", "30m", "1h", "4h", "1d"] as const;
const BROKERS = [
  { id: "binance", label: "Binance" },
  { id: "bybit", label: "Bybit" },
  { id: "mt5", label: "MT5" },
] as const;

const DAYS = [
  { id: 1, label: "L" },
  { id: 2, label: "M" },
  { id: 3, label: "X" },
  { id: 4, label: "J" },
  { id: 5, label: "V" },
  { id: 6, label: "S" },
  { id: 0, label: "D" },
];

const INDICATOR_OPTIONS: Array<{ id: RuleBlock["indicator"]; label: string; short: string }> = [
  { id: "rsi", label: "RSI", short: "RSI" },
  { id: "emaFast", label: "EMA Rápida", short: "EMA Ráp." },
  { id: "emaSlow", label: "EMA Lenta", short: "EMA Lent." },
  { id: "sma", label: "SMA", short: "SMA" },
  { id: "macd", label: "MACD", short: "MACD" },
  { id: "macd_histogram", label: "Histograma MACD", short: "Hist. MACD" },
  { id: "price", label: "Precio actual", short: "Precio" },
  { id: "bollinger_lower", label: "Bollinger Inferior", short: "BB Inf." },
  { id: "bollinger_middle", label: "Bollinger Media", short: "BB Med." },
  { id: "bollinger_upper", label: "Bollinger Superior", short: "BB Sup." },
  // Acción de Precio, Velas, Liquidez y HTF
  { id: "lower_wick_pct", label: "Mecha Inferior (%)", short: "Mecha Inf.%" },
  { id: "upper_wick_pct", label: "Mecha Superior (%)", short: "Mecha Sup.%" },
  { id: "lower_wick_pts", label: "Mecha Inferior (pts)", short: "Mecha Inf." },
  { id: "upper_wick_pts", label: "Mecha Superior (pts)", short: "Mecha Sup." },
  { id: "body_pct", label: "Cuerpo de Vela (%)", short: "Cuerpo %" },
  { id: "candle_dir", label: "Dirección Vela (1/-1)", short: "Vela Dir" },
  { id: "engulfing", label: "Envolvente (1/-1)", short: "Envolvente" },
  { id: "candle_range_ratio", label: "Spike / Rango (×Med)", short: "Spike ×" },
  { id: "highest_high", label: "Máximo N velas", short: "Máx N" },
  { id: "lowest_low", label: "Mínimo N velas", short: "Mín N" },
  { id: "sweep", label: "Barrido Liquidez (1/-1)", short: "Sweep" },
  { id: "htf_bias", label: "Sesgo Vela Mayor (HTF)", short: "Sesgo HTF" },
  { id: "atr", label: "ATR (Volatilidad)", short: "ATR" },
  { id: "volume_ratio", label: "Volumen Relativo (×)", short: "Vol ×" },
];

const COMPARE_OPTIONS: Array<{ id: RuleBlock["compareIndicator"]; label: string; short: string }> = [
  { id: "emaSlow", label: "EMA Lenta", short: "EMA Lent." },
  { id: "emaFast", label: "EMA Rápida", short: "EMA Ráp." },
  { id: "sma", label: "SMA", short: "SMA" },
  { id: "macd_signal", label: "Señal MACD", short: "Señal" },
  { id: "bollinger_lower", label: "Bollinger Inferior", short: "BB Inf." },
  { id: "bollinger_middle", label: "Bollinger Media", short: "BB Med." },
  { id: "bollinger_upper", label: "Bollinger Superior", short: "BB Sup." },
  { id: "highest_high", label: "Máximo N velas", short: "Máx N" },
  { id: "lowest_low", label: "Mínimo N velas", short: "Mín N" },
  { id: "atr", label: "ATR", short: "ATR" },
  { id: "price", label: "Precio actual", short: "Precio" },
];

const HTF_OPTIONS: HtfIntervalClient[] = ["15m", "30m", "1h", "4h", "1d"];

const OPERATOR_OPTIONS: Array<{ id: BlockOperator; label: string; short: string }> = [
  { id: "<", label: "Menor que (<)", short: "<" },
  { id: "<=", label: "Menor o igual (≤)", short: "≤" },
  { id: ">", label: "Mayor que (>)", short: ">" },
  { id: ">=", label: "Mayor o igual (≥)", short: "≥" },
  { id: "cross_above", label: "Cruza hacia arriba (↗)", short: "↗" },
  { id: "cross_below", label: "Cruza hacia abajo (↘)", short: "↘" },
];

// NODOS FUNCIONABLES (Indicadores + Acción de Precio / Liquidez / HTF + Cronómetro)
type FunctionalNodeOption = {
  id: string;
  label: string;
  shortBtn?: string;
  formula: string;
  tone: "emerald" | "amber" | "sky";
  group: "indicator" | "price_action" | "schedule";
  kind: "rule" | "schedule";
  rule?: Omit<RuleBlock, "id">;
};

const FIVE_FUNCTIONAL_NODES: FunctionalNodeOption[] = [
  {
    id: "fn-rsi",
    label: "RSI",
    shortBtn: "RSI",
    formula: "RSI < 30",
    tone: "emerald",
    group: "indicator",
    kind: "rule",
    rule: {
      zone: "entry",
      indicator: "rsi",
      operator: "<",
      targetType: "number",
      numberValue: "30",
      compareIndicator: "emaSlow",
    },
  },
  {
    id: "fn-ema",
    label: "Cruce EMA",
    shortBtn: "EMA",
    formula: "EMA Ráp. ↗ EMA Lent.",
    tone: "emerald",
    group: "indicator",
    kind: "rule",
    rule: {
      zone: "entry",
      indicator: "emaFast",
      operator: "cross_above",
      targetType: "indicator",
      numberValue: "0",
      compareIndicator: "emaSlow",
    },
  },
  {
    id: "fn-macd",
    label: "MACD",
    shortBtn: "MACD",
    formula: "MACD ↗ Señal",
    tone: "emerald",
    group: "indicator",
    kind: "rule",
    rule: {
      zone: "entry",
      indicator: "macd",
      operator: "cross_above",
      targetType: "indicator",
      numberValue: "0",
      compareIndicator: "macd_signal",
    },
  },
  {
    id: "fn-bollinger",
    label: "Bollinger",
    shortBtn: "BB",
    formula: "Precio < BB Inf.",
    tone: "emerald",
    group: "indicator",
    kind: "rule",
    rule: {
      zone: "entry",
      indicator: "price",
      operator: "<",
      targetType: "indicator",
      numberValue: "0",
      compareIndicator: "bollinger_lower",
    },
  },
  // ACCIÓN DE PRECIO, VELAS, LIQUIDEZ Y HTF
  {
    id: "fn-wick",
    label: "Rechazo / Mecha",
    shortBtn: "Mecha",
    formula: "Mecha Inf.% ≥ 50",
    tone: "amber",
    group: "price_action",
    kind: "rule",
    rule: {
      zone: "entry",
      indicator: "lower_wick_pct",
      operator: ">=",
      targetType: "number",
      numberValue: "50",
      compareIndicator: "price",
    },
  },
  {
    id: "fn-breakout",
    label: "Ruptura Máx/Mín",
    shortBtn: "Ruptura",
    formula: "Precio > Máx N velas",
    tone: "amber",
    group: "price_action",
    kind: "rule",
    rule: {
      zone: "entry",
      indicator: "price",
      operator: ">",
      targetType: "indicator",
      numberValue: "0",
      compareIndicator: "highest_high",
    },
  },
  {
    id: "fn-sweep",
    label: "Barrido Liquidez (Sweep)",
    shortBtn: "Sweep",
    formula: "Sweep ≥ 1 (trampa BUY)",
    tone: "amber",
    group: "price_action",
    kind: "rule",
    rule: {
      zone: "entry",
      indicator: "sweep",
      operator: ">=",
      targetType: "number",
      numberValue: "1",
      compareIndicator: "price",
    },
  },
  {
    id: "fn-engulfing",
    label: "Envolvente (Engulfing)",
    shortBtn: "Envolv.",
    formula: "Envolvente ≥ 1",
    tone: "amber",
    group: "price_action",
    kind: "rule",
    rule: {
      zone: "entry",
      indicator: "engulfing",
      operator: ">=",
      targetType: "number",
      numberValue: "1",
      compareIndicator: "price",
    },
  },
  {
    id: "fn-spike",
    label: "Spike / Vela Impulso",
    shortBtn: "Spike",
    formula: "Spike × ≥ 3",
    tone: "amber",
    group: "price_action",
    kind: "rule",
    rule: {
      zone: "entry",
      indicator: "candle_range_ratio",
      operator: ">=",
      targetType: "number",
      numberValue: "3",
      compareIndicator: "price",
    },
  },
  {
    id: "fn-htf",
    label: "Filtro Vela Mayor (HTF)",
    shortBtn: "HTF",
    formula: "Sesgo H1 ≥ 1",
    tone: "amber",
    group: "price_action",
    kind: "rule",
    rule: {
      zone: "entry",
      indicator: "htf_bias",
      operator: ">=",
      targetType: "number",
      numberValue: "1",
      compareIndicator: "price",
    },
  },
  {
    id: "fn-vol",
    label: "Volumen Relativo",
    shortBtn: "Vol",
    formula: "Vol × ≥ 1.5",
    tone: "amber",
    group: "price_action",
    kind: "rule",
    rule: {
      zone: "entry",
      indicator: "volume_ratio",
      operator: ">=",
      targetType: "number",
      numberValue: "1.5",
      compareIndicator: "price",
    },
  },
  {
    id: "fn-schedule",
    label: "Cronómetro / Horario",
    formula: "Sesiones, reloj y cierre",
    tone: "sky",
    group: "schedule",
    kind: "schedule",
  },
];

const DRAG_MIME = "application/x-orion-fn-node";
const DRAG_SUB_MIME = "application/x-orion-sub-strategy";

const DEFAULT_PARAMS: IndicatorParams = {
  rsiPeriod: "14",
  emaFast: "9",
  emaSlow: "21",
  smaPeriod: "50",
  macdFast: "12",
  macdSlow: "26",
  macdSignal: "9",
  bbPeriod: "20",
  bbStdDev: "2",
  structurePeriod: "20",
  atrPeriod: "14",
  volumePeriod: "20",
  htfInterval: "1h",
};

function suggestPipSize(sym: string): string {
  const s = (sym || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (s.includes("XAU") || s.includes("GOLD")) return "0.1";
  if (s.includes("XAG") || s.includes("SILVER")) return "0.01";
  if (s.endsWith("JPY")) return "0.01";
  if (/^(EUR|GBP|AUD|NZD|USD|CAD|CHF){2}$/.test(s)) return "0.0001";
  return "1";
}

interface CustomRiskState {
  mode: "pct" | "pips" | "rr";
  pipSize: string;
  slPips: string;
  tpPips: string;
  rrRatio: string;
  breakEvenTriggerPips: string;
  breakEvenOffsetPips: string;
  trailingTriggerPips: string;
  trailingStepPips: string;
  dailyQuota: string;
  maxConsecutiveLosses: string;
  cooldownAfterSlMin: string;
  orderType: "market" | "limit";
}

const DEFAULT_CUSTOM_RISK: CustomRiskState = {
  mode: "pct",
  pipSize: "1",
  slPips: "30",
  tpPips: "60",
  rrRatio: "2",
  breakEvenTriggerPips: "",
  breakEvenOffsetPips: "0",
  trailingTriggerPips: "",
  trailingStepPips: "20",
  dailyQuota: "0",
  maxConsecutiveLosses: "0",
  cooldownAfterSlMin: "0",
  orderType: "market",
};

function uid() {
  return `r_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

function posNum(v: string, fallback: number): number {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function anyNum(v: string, fallback: number): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function shortInd(id: string): string {
  return (
    INDICATOR_OPTIONS.find((o) => o.id === id)?.short ||
    COMPARE_OPTIONS.find((o) => o.id === id)?.short ||
    id
  );
}

function shortOp(op: BlockOperator): string {
  return OPERATOR_OPTIONS.find((o) => o.id === op)?.short || op;
}

function formatRuleShort(b: RuleBlock): string {
  const rhs = b.targetType === "indicator" ? shortInd(b.compareIndicator) : b.numberValue;
  return `${shortInd(b.indicator)} ${shortOp(b.operator)} ${rhs}`;
}

function layoutVertical(keys: string[], width: number, leftPanelOpen: boolean): Record<string, NodePos> {
  const leftOffset = leftPanelOpen ? 444 : 68;
  const usableWidth = Math.max(NODE_W + 48, width - leftOffset);
  const centerX = Math.max(leftOffset + 20, Math.round(leftOffset + (usableWidth - NODE_W) / 2));
  const map: Record<string, NodePos> = {};
  keys.forEach((key, idx) => {
    map[key] = { x: centerX, y: 78 + idx * 114 };
  });
  return map;
}

function parseConditionToRule(
  raw: Record<string, unknown>,
  zone: "entry" | "entry_short" | "exit"
): RuleBlock {
  const rawInd = String(raw.indicator || "rsi");
  const validInd = INDICATOR_OPTIONS.some((o) => o.id === rawInd)
    ? (rawInd as RuleBlock["indicator"])
    : "rsi";
  const rawOp = String(raw.operator || "<");
  const validOp = OPERATOR_OPTIONS.some((o) => o.id === rawOp)
    ? (rawOp as BlockOperator)
    : "<";
  const isStrTarget = typeof raw.value === "string" && COMPARE_OPTIONS.some((o) => o.id === raw.value);

  return {
    id: uid(),
    zone,
    indicator: validInd,
    operator: validOp,
    targetType: isStrTarget ? "indicator" : "number",
    numberValue: isStrTarget ? "0" : String(raw.value ?? 30),
    compareIndicator: isStrTarget ? (raw.value as RuleBlock["compareIndicator"]) : "emaSlow",
  };
}

export default function StrategyBlockBuilder({
  accounts,
  strategies,
  loadingStrategies,
  saving,
  backtesting,
  backtest,
  onClearBacktest,
  onSave,
  onBacktest,
  onToggleStrategy,
  onDeleteStrategy,
}: StrategyBlockBuilderProps) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState("Nueva Estrategia");
  const [description, setDescription] = useState("");
  const [broker, setBroker] = useState("binance");
  const [brokerAccountId, setBrokerAccountId] = useState("");
  const [symbol, setSymbol] = useState("BTCUSDT");
  const [interval, setInterval] = useState("15m");
  const [direction, setDirection] = useState<"both" | "long" | "short">("both");
  const [logic, setLogic] = useState<"AND" | "OR">("AND");
  const [quantity, setQuantity] = useState("0.001");
  const [stopLoss, setStopLoss] = useState("2");
  const [takeProfit, setTakeProfit] = useState("4");
  const [customRisk, setCustomRisk] = useState<CustomRiskState>(DEFAULT_CUSTOM_RISK);

  const [rules, setRules] = useState<RuleBlock[]>([
    {
      id: "e1",
      zone: "entry",
      indicator: "rsi",
      operator: "<",
      targetType: "number",
      numberValue: "30",
      compareIndicator: "emaSlow",
    },
    {
      id: "x1",
      zone: "exit",
      indicator: "rsi",
      operator: ">",
      targetType: "number",
      numberValue: "70",
      compareIndicator: "emaSlow",
    },
  ]);

  const [useSchedule, setUseSchedule] = useState(false);
  const [scheduleTimezone, setScheduleTimezone] = useState<ScheduleTimezoneId>("America/Guayaquil");
  const [scheduleWindows, setScheduleWindows] = useState<ScheduleWindow[]>([
    { start: "08:00", end: "16:00" },
  ]);
  const [autoCloseAt, setAutoCloseAt] = useState("");
  const [maxTradeDurationMin, setMaxTradeDurationMin] = useState("");
  const [activeDays, setActiveDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [params, setParams] = useState<IndicatorParams>(DEFAULT_PARAMS);

  const [viewMode, setViewMode] = useState<"hub" | "canvas">("hub");
  const [hubSearch, setHubSearch] = useState("");
  const [hubFilter, setHubFilter] = useState<"all" | "trees" | "single" | "active">("all");
  const [quickAddMenu, setQuickAddMenu] = useState<{ x: number; y: number } | null>(null);
  const [quickAddSearch, setQuickAddSearch] = useState("");
  const [panelOpen, setPanelOpen] = useState(false);
  const [rightMode, setRightMode] = useState<"options" | "edit" | "saved">("edit");
  const [editTab, setEditTab] = useState<"market" | "rules" | "risk" | "schedule">("market");
  const [showAdvancedMotor, setShowAdvancedMotor] = useState(false);
  const [selectedNode, setSelectedNode] = useState<SelectedNode>({ kind: "rule", id: "e1" });
  const [canvasDragActive, setCanvasDragActive] = useState(false);
  const [clockNow, setClockNow] = useState<number>(() => Date.now());

  useEffect(() => {
    if (viewMode !== "canvas") return;
    if (!useSchedule && editTab !== "schedule") return;
    setClockNow(Date.now());
    const id = window.setInterval(() => setClockNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [viewMode, useSchedule, editTab]);

  const liveSchedule = useMemo(
    () => computeLiveScheduleStatus(clockNow, scheduleTimezone, scheduleWindows, activeDays),
    [clockNow, scheduleTimezone, scheduleWindows, activeDays]
  );

  function selectNodeAndTab(sel: SelectedNode) {
    setSelectedNode(sel);
    if (sel.kind === "market") setEditTab("market");
    else if (sel.kind === "rule" || sel.kind === "sub") setEditTab("rules");
    else if (sel.kind === "schedule") setEditTab("schedule");
    else setEditTab("risk");
  }

  // Motor privado (solo si la estrategia propia del usuario lo tiene) + sub-estrategias propias en árbol
  const [jcPresetId, setJcPresetId] = useState<JcPresetId | null>(null);
  const [jcParams, setJcParams] = useState<JcStrategyParams>({});
  const [subStrategies, setSubStrategies] = useState<SubStrategyRef[]>([]);

  const activeJcPreset = useMemo(
    () => (jcPresetId ? getJcPresetClient(jcPresetId) || null : null),
    [jcPresetId]
  );

  const [liveMonitorId, setLiveMonitorId] = useState<number | null>(null);

  const liveMonitorStrategy = useMemo(
    () => (liveMonitorId ? strategies.find((s) => s.id === liveMonitorId) || null : null),
    [liveMonitorId, strategies]
  );

  // Estrategia actualmente abierta en el lienzo (si ya está guardada)
  const currentStrategyRecord = useMemo(
    () => (editingId ? strategies.find((s) => s.id === editingId) || null : null),
    [editingId, strategies]
  );

  // Solo estrategias propias del usuario actual disponibles para agregar al árbol (excluye la actual)
  const composableStrategies = useMemo(
    () => strategies.filter((s) => s.id !== editingId),
    [strategies, editingId]
  );

  // Cerrar popover + del lienzo con Escape
  useEffect(() => {
    if (!quickAddMenu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setQuickAddMenu(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [quickAddMenu]);

  const hubStrategies = useMemo(() => {
    const q = hubSearch.trim().toLowerCase();
    return strategies.filter((st) => {
      const cfg = (st.config || {}) as unknown as Record<string, unknown>;
      const isTree =
        cfg.type === "thought_tree" ||
        (Array.isArray(cfg.subStrategies) && cfg.subStrategies.length > 0);
      if (hubFilter === "trees" && !isTree) return false;
      if (hubFilter === "single" && isTree) return false;
      if (hubFilter === "active" && !st.isActive) return false;
      if (!q) return true;
      const jcTag = cfg.jcPreset ? getJcPresetClient(String(cfg.jcPreset))?.tag || "" : "";
      const hay = `${st.name} ${st.description || ""} ${String(cfg.symbol || "")} ${String(
        cfg.broker || ""
      )} ${jcTag}`.toLowerCase();
      return hay.includes(q);
    });
  }, [strategies, hubSearch, hubFilter]);

  const hubCounts = useMemo(() => {
    let trees = 0;
    let active = 0;
    for (const st of strategies) {
      const cfg = (st.config || {}) as unknown as Record<string, unknown>;
      if (
        cfg.type === "thought_tree" ||
        (Array.isArray(cfg.subStrategies) && cfg.subStrategies.length > 0)
      ) {
        trees++;
      }
      if (st.isActive) active++;
    }
    return { total: strategies.length, trees, single: strategies.length - trees, active };
  }, [strategies]);

  const canvasRef = useRef<HTMLFormElement>(null);
  const [positions, setPositions] = useState<Record<string, NodePos>>({
    market: { x: 260, y: 78 },
    "rule:e1": { x: 260, y: 192 },
    "rule:x1": { x: 260, y: 306 },
    risk: { x: 260, y: 420 },
  });

  const dragRef = useRef<{
    key: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  const entryRules = useMemo(() => rules.filter((r) => r.zone === "entry"), [rules]);
  const shortEntryRules = useMemo(() => rules.filter((r) => r.zone === "entry_short"), [rules]);
  const exitRules = useMemo(() => rules.filter((r) => r.zone === "exit"), [rules]);

  const orderedNodes = useMemo(() => {
    const list: Array<{
      key: string;
      select: SelectedNode;
      badge: string;
      title: string;
      subtitle: string;
      tone: "gold" | "emerald" | "amber" | "red" | "sky" | "violet";
      removable?: boolean;
      onRemove?: () => void;
    }> = [];

    const dirSuffix =
      direction === "long" ? " · Solo BUY" : direction === "short" ? " · Solo SELL" : "";

    list.push({
      key: "market",
      select: { kind: "market" },
      badge: "Mercado",
      title: formatMarketPair(symbol),
      subtitle: `${broker.toUpperCase()} · ${interval}${dirSuffix}`,
      tone: "gold",
    });

    if (activeJcPreset) {
      list.push({
        key: "jc_engine",
        select: { kind: "jc_engine" },
        badge: `Motor · ${activeJcPreset.tag}`,
        title: activeJcPreset.shortName,
        subtitle: `SL ${jcParams.slPips ?? activeJcPreset.defaultParams.slPips}p · Banda ±${
          jcParams.entryBandPips ?? activeJcPreset.defaultParams.entryBandPips
        }p`,
        tone: "emerald",
        removable: true,
        onRemove: () => {
          setJcPresetId(null);
          setJcParams({});
          setSelectedNode({ kind: "market" });
        },
      });
    }

    for (const sub of subStrategies) {
      const found = strategies.find((s) => s.id === sub.strategyId);
      const subCfg = (found?.config || {}) as unknown as Record<string, unknown>;
      const roleLabel =
        sub.role === "exit" ? "Salida" : sub.role === "confirm" ? "Confirmación" : "Entrada";
      list.push({
        key: `sub:${sub.strategyId}`,
        select: { kind: "sub", strategyId: sub.strategyId },
        badge: `Estrategia · ${roleLabel}`,
        title: found?.name || sub.name || `Estrategia #${sub.strategyId}`,
        subtitle: found
          ? `${formatMarketPair(String(subCfg.symbol || symbol))} · ${String(subCfg.interval || interval)}`
          : "Vinculada al árbol",
        tone: "violet",
        removable: true,
        onRemove: () => removeSubStrategy(sub.strategyId),
      });
    }

    const ruleSubtitle = (r: RuleBlock) => {
      const rhs = r.targetType === "indicator" ? r.compareIndicator : "";
      if (r.indicator === "rsi") return `Periodo ${params.rsiPeriod}`;
      if (r.indicator === "emaFast" || r.indicator === "emaSlow" || rhs === "emaFast" || rhs === "emaSlow") {
        return `EMA ${params.emaFast}/${params.emaSlow}`;
      }
      if (r.indicator.startsWith("macd") || rhs.startsWith("macd")) {
        return `MACD ${params.macdFast}/${params.macdSlow}/${params.macdSignal}`;
      }
      if (r.indicator.startsWith("bollinger") || rhs.startsWith("bollinger")) {
        return `BB ${params.bbPeriod} · ${params.bbStdDev}σ`;
      }
      if (r.indicator === "sma" || rhs === "sma") {
        return `SMA ${params.smaPeriod}`;
      }
      if (
        r.indicator === "highest_high" ||
        r.indicator === "lowest_low" ||
        r.indicator === "sweep" ||
        rhs === "highest_high" ||
        rhs === "lowest_low"
      ) {
        return `Estructura ${params.structurePeriod} velas`;
      }
      if (r.indicator === "htf_bias") return `Vela mayor ${params.htfInterval}`;
      if (r.indicator === "atr" || rhs === "atr") return `ATR ${params.atrPeriod}`;
      if (r.indicator === "volume_ratio") return `Volumen ${params.volumePeriod}v`;
      if (
        r.indicator.includes("wick") ||
        r.indicator === "body_pct" ||
        r.indicator === "candle_dir" ||
        r.indicator === "engulfing" ||
        r.indicator === "candle_range_ratio"
      ) {
        return "Acción de precio";
      }
      return "Condicional";
    };

    for (const r of entryRules) {
      list.push({
        key: `rule:${r.id}`,
        select: { kind: "rule", id: r.id },
        badge: shortEntryRules.length > 0 || direction === "long" ? "Entrada BUY" : "Entrada",
        title: formatRuleShort(r),
        subtitle: ruleSubtitle(r),
        tone: "emerald",
        removable: true,
        onRemove: () => removeRule(r.id),
      });
    }

    for (const r of shortEntryRules) {
      list.push({
        key: `rule:${r.id}`,
        select: { kind: "rule", id: r.id },
        badge: "Entrada SELL",
        title: formatRuleShort(r),
        subtitle: ruleSubtitle(r),
        tone: "amber",
        removable: true,
        onRemove: () => removeRule(r.id),
      });
    }

    if (useSchedule) {
      const winSummary = scheduleWindows
        .map((w) => `${w.start}–${w.end}`)
        .join(" / ");
      const maxMinTag = maxTradeDurationMin ? ` · Máx ${maxTradeDurationMin}m` : "";
      list.push({
        key: "schedule",
        select: { kind: "schedule" },
        badge: liveSchedule.inSession ? "En sesión" : "Cronómetro",
        title: `${winSummary} ${tzShortLabel(scheduleTimezone)}`,
        subtitle: `${liveSchedule.countdownLabel} ${liveSchedule.countdownText}${maxMinTag}`,
        tone: "sky",
        removable: true,
        onRemove: () => {
          setUseSchedule(false);
          selectNodeAndTab({ kind: "market" });
        },
      });
    }

    for (const r of exitRules) {
      list.push({
        key: `rule:${r.id}`,
        select: { kind: "rule", id: r.id },
        badge: "Salida",
        title: formatRuleShort(r),
        subtitle: "Cierre automático",
        tone: "red",
        removable: true,
        onRemove: () => removeRule(r.id),
      });
    }

    if (activeJcPreset) {
      list.push({
        key: "jc_exit",
        select: { kind: "jc_exit" },
        badge: "Salida & Candado",
        title: `Cupo ${(jcParams.dailyQuota ?? activeJcPreset.defaultParams.dailyQuota) || "Libre"} · Máx ${
          jcParams.maxConsecutiveLosses ?? activeJcPreset.defaultParams.maxConsecutiveLosses
        } SL`,
        subtitle: activeJcPreset.scheduleLabel,
        tone: "sky",
      });
    }

    const riskSummary = activeJcPreset
      ? `SL ${jcParams.slPips ?? activeJcPreset.defaultParams.slPips}p · ${
          (jcParams.tpMinPips ?? activeJcPreset.defaultParams.tpMinPips) > 0
            ? `TP ${jcParams.tpMinPips ?? activeJcPreset.defaultParams.tpMinPips}p`
            : "Candado"
        }`
      : customRisk.mode === "rr"
        ? `SL ${customRisk.slPips}p · R:R 1:${customRisk.rrRatio}${
            customRisk.breakEvenTriggerPips ? ` · BE ${customRisk.breakEvenTriggerPips}p` : ""
          }`
        : customRisk.mode === "pips"
          ? `SL ${customRisk.slPips}p · TP ${customRisk.tpPips}p${
              customRisk.breakEvenTriggerPips ? ` · BE ${customRisk.breakEvenTriggerPips}p` : ""
            }`
          : `SL ${stopLoss}% · TP ${takeProfit}%${
              customRisk.breakEvenTriggerPips ? ` · BE ${customRisk.breakEvenTriggerPips}p` : ""
            }`;

    list.push({
      key: "risk",
      select: { kind: "risk" },
      badge: "Ejecutar",
      title: `${quantity} ${broker === "mt5" ? "lotes" : formatMarketPair(symbol).split("/")[0]}`,
      subtitle: riskSummary,
      tone: "gold",
    });

    return list;
  }, [
    symbol,
    broker,
    interval,
    direction,
    activeJcPreset,
    jcParams,
    subStrategies,
    strategies,
    entryRules,
    shortEntryRules,
    exitRules,
    params,
    useSchedule,
    scheduleWindows,
    scheduleTimezone,
    maxTradeDurationMin,
    liveSchedule.inSession,
    liveSchedule.countdownLabel,
    liveSchedule.countdownText,
    quantity,
    stopLoss,
    takeProfit,
    customRisk,
  ]);

  const autoSnapRef = useRef(false);

  // Posicionar nodos nuevos automáticamente (y re-ordenar limpio al agregar/soltar en la gráfica)
  useEffect(() => {
    const width = canvasRef.current?.clientWidth || 1000;
    const keys = orderedNodes.map((n) => n.key);

    if (autoSnapRef.current) {
      autoSnapRef.current = false;
      setPositions(layoutVertical(keys, width, panelOpen));
      return;
    }

    setPositions((prev) => {
      const leftOffset = panelOpen ? 444 : 68;
      const usableW = Math.max(NODE_W + 48, width - leftOffset);
      const centerX = Math.max(leftOffset + 20, Math.round(leftOffset + (usableW - NODE_W) / 2));
      let changed = false;
      const next = { ...prev };
      orderedNodes.forEach((n, idx) => {
        if (!next[n.key]) {
          next[n.key] = { x: centerX, y: 78 + idx * 114 };
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, [orderedNodes, panelOpen]);

  // Centrar al montar
  useEffect(() => {
    const width = canvasRef.current?.clientWidth || 1000;
    setPositions(layoutVertical(orderedNodes.map((n) => n.key), width, false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Arrastre libre de cualquier cuadro por toda la pantalla
  useEffect(() => {
    function onPointerMove(e: PointerEvent) {
      const d = dragRef.current;
      if (!d) return;
      const dx = e.clientX - d.startClientX;
      const dy = e.clientY - d.startClientY;
      if (!d.moved && Math.hypot(dx, dy) > 4) d.moved = true;
      if (!d.moved) return;

      const rect = canvasRef.current?.getBoundingClientRect();
      const maxX = Math.max(24, (rect?.width || 1000) - NODE_W - 16);
      const maxY = Math.max(24, (rect?.height || 640) - NODE_H - 60);

      setPositions((prev) => ({
        ...prev,
        [d.key]: {
          x: Math.min(maxX, Math.max(16, Math.round(d.origX + dx))),
          y: Math.min(maxY, Math.max(64, Math.round(d.origY + dy))),
        },
      }));
    }
    function onPointerUp() {
      dragRef.current = null;
    }
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, []);

  const strategyMarkets = useMemo(() => getMarketsForBroker(broker), [broker]);
  const brokerAccounts = useMemo(
    () => accounts.filter((a) => a.brokerId === broker && a.status === "connected"),
    [accounts, broker]
  );

  const usedIndicators = useMemo(() => {
    const keys = new Set<string>();
    for (const b of rules) {
      keys.add(b.indicator);
      if (b.targetType === "indicator") keys.add(b.compareIndicator);
    }
    return {
      rsi: keys.has("rsi"),
      ema: keys.has("emaFast") || keys.has("emaSlow"),
      sma: keys.has("sma"),
      macd: keys.has("macd") || keys.has("macd_signal") || keys.has("macd_histogram"),
      bollinger:
        keys.has("bollinger_upper") || keys.has("bollinger_middle") || keys.has("bollinger_lower"),
      structure: keys.has("highest_high") || keys.has("lowest_low") || keys.has("sweep"),
      atr: keys.has("atr"),
      volume: keys.has("volume_ratio"),
      htf: keys.has("htf_bias"),
    };
  }, [rules]);

  function startNewStrategy(blankTree = false) {
    setJcPresetId(null);
    setJcParams({});
    setSubStrategies([]);
    setEditingId(null);
    setName(blankTree ? `Árbol ${strategies.length + 1}` : `Estrategia ${strategies.length + 1}`);
    setDescription("");
    setBroker("binance");
    setBrokerAccountId("");
    setSymbol("BTCUSDT");
    setInterval("15m");
    setDirection("both");
    setLogic("AND");
    setQuantity("0.001");
    setStopLoss("2");
    setTakeProfit("4");
    setCustomRisk({ ...DEFAULT_CUSTOM_RISK, pipSize: suggestPipSize("BTCUSDT") });
    setScheduleTimezone("America/Guayaquil");
    setScheduleWindows([{ start: "08:00", end: "16:00" }]);
    setAutoCloseAt("");
    setMaxTradeDurationMin("");
    setActiveDays([1, 2, 3, 4, 5]);
    if (blankTree) {
      setRules([]);
      setUseSchedule(false);
      setParams(DEFAULT_PARAMS);
      const width = canvasRef.current?.clientWidth || 1000;
      setPositions(layoutVertical(["market", "risk"], width, false));
      selectNodeAndTab({ kind: "market" });
      setRightMode("options");
      setPanelOpen(false);
      setQuickAddMenu(null);
      setViewMode("canvas");
      return;
    }
    const e1: RuleBlock = {
      id: uid(),
      zone: "entry",
      indicator: "rsi",
      operator: "<",
      targetType: "number",
      numberValue: "30",
      compareIndicator: "emaSlow",
    };
    const x1: RuleBlock = {
      id: uid(),
      zone: "exit",
      indicator: "rsi",
      operator: ">",
      targetType: "number",
      numberValue: "70",
      compareIndicator: "emaSlow",
    };
    setRules([e1, x1]);
    setUseSchedule(false);
    setParams(DEFAULT_PARAMS);
    const width = canvasRef.current?.clientWidth || 1000;
    setPositions(layoutVertical(["market", `rule:${e1.id}`, `rule:${x1.id}`, "risk"], width, false));
    setSelectedNode({ kind: "rule", id: e1.id });
    setRightMode("edit");
    setPanelOpen(false);
    setQuickAddMenu(null);
    setViewMode("canvas");
  }

  function addSubStrategyToTree(item: StrategyRecord) {
    if (item.id === editingId) return;
    if (subStrategies.some((s) => s.strategyId === item.id)) {
      setSelectedNode({ kind: "sub", strategyId: item.id });
      setRightMode("edit");
      return;
    }
    const nextRef: SubStrategyRef = {
      strategyId: item.id,
      name: item.name,
      role: "entry",
    };
    autoSnapRef.current = true;
    setSubStrategies((prev) => [...prev, nextRef]);

    // Si es la primera estrategia agregada a un árbol en blanco, adopta su broker/mercado por comodidad
    if (!editingId && subStrategies.length === 0 && !jcPresetId) {
      const childCfg = (item.config || {}) as unknown as Record<string, unknown>;
      if (childCfg.broker) setBroker(String(childCfg.broker));
      if (childCfg.symbol) setSymbol(String(childCfg.symbol));
      if (childCfg.interval) setInterval(String(childCfg.interval));
      if (childCfg.quantity) setQuantity(String(childCfg.quantity));
    }

    setSelectedNode({ kind: "sub", strategyId: item.id });
  }

  function updateSubStrategyRole(strategyId: number, role: "entry" | "confirm" | "exit") {
    setSubStrategies((prev) =>
      prev.map((s) => (s.strategyId === strategyId ? { ...s, role } : s))
    );
  }

  function removeSubStrategy(strategyId: number) {
    autoSnapRef.current = true;
    setSubStrategies((prev) => prev.filter((s) => s.strategyId !== strategyId));
    setPositions((prev) => {
      const next = { ...prev };
      delete next[`sub:${strategyId}`];
      return next;
    });
    if (selectedNode.kind === "sub" && selectedNode.strategyId === strategyId) {
      setSelectedNode({ kind: "market" });
    }
  }

  function loadStrategyToCanvas(item: StrategyRecord) {
    const cfg = (item.config || {}) as unknown as Record<string, unknown>;
    const inds = (cfg.indicators || {}) as Record<string, Record<string, unknown>>;
    const loadedEntry = Array.isArray(cfg.entryConditions)
      ? cfg.entryConditions.map((c) => parseConditionToRule(c as Record<string, unknown>, "entry"))
      : [];
    const loadedShortEntry = Array.isArray(cfg.shortEntryConditions)
      ? cfg.shortEntryConditions.map((c) => parseConditionToRule(c as Record<string, unknown>, "entry_short"))
      : [];
    const loadedExit = Array.isArray(cfg.exitConditions)
      ? cfg.exitConditions.map((c) => parseConditionToRule(c as Record<string, unknown>, "exit"))
      : [];
    const tf = cfg.timeFilter as
      | {
          activeHours?: Array<{ start?: number; end?: number }>;
          windows?: Array<{ start?: string; end?: string }>;
          activeDays?: number[];
          timezone?: string;
          autoCloseAt?: string | null;
          maxTradeDurationMin?: number | null;
        }
      | undefined;
    const loadedSubs: SubStrategyRef[] = Array.isArray(cfg.subStrategies)
      ? (cfg.subStrategies as SubStrategyRef[]).filter(
          (r) => r && Number.isFinite(Number(r.strategyId)) && Number(r.strategyId) !== item.id
        )
      : [];

    const preset = cfg.jcPreset ? getJcPresetClient(String(cfg.jcPreset)) || null : null;
    const savedJcParams = (cfg.jcParams || {}) as JcStrategyParams;

    setEditingId(item.id);
    setName(item.name);
    setDescription(item.description || "");
    setBroker(String(cfg.broker || preset?.defaultBroker || "binance"));
    setBrokerAccountId(cfg.brokerAccountId ? String(cfg.brokerAccountId) : "");
    setSymbol(String(cfg.symbol || preset?.defaultSymbol || "BTCUSDT"));
    setInterval(String(cfg.interval || preset?.interval || "15m"));
    setDirection(
      cfg.direction === "long" || cfg.direction === "short" ? cfg.direction : "both"
    );
    setLogic(cfg.logic === "OR" ? "OR" : "AND");
    setQuantity(String(cfg.quantity ?? preset?.defaultQuantity ?? "0.001"));
    setStopLoss(String(cfg.stop_loss_pct ?? "2"));
    setTakeProfit(String(cfg.take_profit_pct ?? (preset ? "0" : "4")));
    const rc = (cfg.riskConfig || {}) as Record<string, unknown>;
    const loadedSym = String(cfg.symbol || preset?.defaultSymbol || "BTCUSDT");
    setCustomRisk({
      mode: rc.mode === "pips" || rc.mode === "rr" ? rc.mode : "pct",
      pipSize: rc.pipSize ? String(rc.pipSize) : suggestPipSize(loadedSym),
      slPips: rc.slPips ? String(rc.slPips) : "30",
      tpPips: rc.tpPips ? String(rc.tpPips) : "60",
      rrRatio: rc.rrRatio ? String(rc.rrRatio) : "2",
      breakEvenTriggerPips: rc.breakEvenTriggerPips ? String(rc.breakEvenTriggerPips) : "",
      breakEvenOffsetPips: rc.breakEvenOffsetPips != null ? String(rc.breakEvenOffsetPips) : "0",
      trailingTriggerPips: rc.trailingTriggerPips ? String(rc.trailingTriggerPips) : "",
      trailingStepPips: rc.trailingStepPips ? String(rc.trailingStepPips) : "20",
      dailyQuota: rc.dailyQuota != null ? String(rc.dailyQuota) : "0",
      maxConsecutiveLosses: rc.maxConsecutiveLosses != null ? String(rc.maxConsecutiveLosses) : "0",
      cooldownAfterSlMin: rc.cooldownAfterSlMin != null ? String(rc.cooldownAfterSlMin) : "0",
      orderType: rc.orderType === "limit" ? "limit" : "market",
    });
    setJcPresetId(preset ? preset.id : null);
    setJcParams(preset ? { ...preset.defaultParams, ...savedJcParams } : {});
    setSubStrategies(loadedSubs);
    setRules([...loadedEntry, ...loadedShortEntry, ...loadedExit]);
    setParams({
      rsiPeriod: String(inds.rsi?.period ?? "14"),
      emaFast: String(inds.ema?.fast ?? "9"),
      emaSlow: String(inds.ema?.slow ?? "21"),
      smaPeriod: String(inds.sma?.period ?? "50"),
      macdFast: String(inds.macd?.fast ?? "12"),
      macdSlow: String(inds.macd?.slow ?? "26"),
      macdSignal: String(inds.macd?.signal ?? "9"),
      bbPeriod: String(inds.bollinger?.period ?? "20"),
      bbStdDev: String(inds.bollinger?.stdDev ?? "2"),
      structurePeriod: String(inds.structure?.period ?? "20"),
      atrPeriod: String(inds.atr?.period ?? "14"),
      volumePeriod: String(inds.volume?.period ?? "20"),
      htfInterval: HTF_OPTIONS.includes(String(inds.htf?.interval) as HtfIntervalClient)
        ? (String(inds.htf?.interval) as HtfIntervalClient)
        : "1h",
    });

    const hasSchedule = Boolean(
      tf &&
        (tf.windows?.length ||
          tf.activeHours?.length ||
          tf.activeDays?.length ||
          tf.autoCloseAt ||
          tf.maxTradeDurationMin)
    );
    if (hasSchedule && tf) {
      setUseSchedule(true);
      const validTz = TIMEZONE_OPTIONS.some((t) => t.id === tf.timezone)
        ? (tf.timezone as ScheduleTimezoneId)
        : "America/Guayaquil";
      setScheduleTimezone(validTz);
      if (tf.windows && tf.windows.length > 0) {
        setScheduleWindows(
          tf.windows.slice(0, 2).map((w) => ({
            start: w.start || "08:00",
            end: w.end || "16:00",
          }))
        );
      } else if (tf.activeHours && tf.activeHours.length > 0) {
        setScheduleWindows(
          tf.activeHours.slice(0, 2).map((h) => ({
            start: `${String(h.start ?? 8).padStart(2, "0")}:00`,
            end: `${String(h.end ?? 20).padStart(2, "0")}:00`,
          }))
        );
      } else {
        setScheduleWindows([{ start: "08:00", end: "16:00" }]);
      }
      setActiveDays(tf.activeDays?.length ? tf.activeDays : [1, 2, 3, 4, 5]);
      setAutoCloseAt(tf.autoCloseAt ? String(tf.autoCloseAt) : "");
      setMaxTradeDurationMin(
        tf.maxTradeDurationMin && Number(tf.maxTradeDurationMin) > 0
          ? String(tf.maxTradeDurationMin)
          : ""
      );
    } else {
      setUseSchedule(false);
      setScheduleTimezone("America/Guayaquil");
      setScheduleWindows([{ start: "08:00", end: "16:00" }]);
      setAutoCloseAt("");
      setMaxTradeDurationMin("");
      setActiveDays([1, 2, 3, 4, 5]);
    }

    const keys = [
      "market",
      ...(preset ? ["jc_engine"] : []),
      ...loadedSubs.map((s) => `sub:${s.strategyId}`),
      ...loadedEntry.map((r) => `rule:${r.id}`),
      ...loadedShortEntry.map((r) => `rule:${r.id}`),
      ...(hasSchedule ? ["schedule"] : []),
      ...loadedExit.map((r) => `rule:${r.id}`),
      ...(preset ? ["jc_exit"] : []),
      "risk",
    ];
    const width = canvasRef.current?.clientWidth || 1000;
    setPositions(layoutVertical(keys, width, false));
    selectNodeAndTab(
      preset
        ? { kind: "jc_engine" }
        : loadedSubs.length > 0
          ? { kind: "sub", strategyId: loadedSubs[0].strategyId }
          : { kind: "market" }
    );
    setRightMode("edit");
    setQuickAddMenu(null);
    setViewMode("canvas");
  }

  async function duplicateFromHub(item: StrategyRecord) {
    const cfg = (item.config || {}) as unknown as Record<string, unknown>;
    await onSave({
      editingId: null,
      name: `${item.name} (Copia)`,
      description: item.description || "",
      broker: String(cfg.broker || "mt5"),
      symbol: String(cfg.symbol || "BTCUSDT"),
      interval: String(cfg.interval || "15m"),
      config: { ...cfg },
    });
  }

  function handleBrokerChange(nextBroker: string) {
    setBroker(nextBroker);
    setBrokerAccountId("");
    const nextMarkets = getMarketsForBroker(nextBroker);
    if (!nextMarkets.some((m) => m.symbol === symbol)) {
      setSymbol(defaultSymbolForBroker(nextBroker));
    }
    if (nextBroker === "mt5" && quantity === "0.001") setQuantity("0.10");
    if (nextBroker !== "mt5" && quantity === "0.10") setQuantity("0.001");
  }

  function autoArrange() {
    const width = canvasRef.current?.clientWidth || 1000;
    setPositions(layoutVertical(orderedNodes.map((n) => n.key), width, panelOpen));
  }

  function addFunctionalNode(opt: FunctionalNodeOption) {
    if (opt.kind === "schedule") {
      autoSnapRef.current = true;
      setUseSchedule(true);
      selectNodeAndTab({ kind: "schedule" });
      setRightMode("edit");
      setPanelOpen(true);
      return;
    }
    if (!opt.rule) return;
    const created: RuleBlock = { id: uid(), ...opt.rule };
    autoSnapRef.current = true;
    setRules((prev) => [...prev, created]);
    selectNodeAndTab({ kind: "rule", id: created.id });
  }

  function updateRule(id: string, patch: Partial<RuleBlock>) {
    setRules((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  function removeRule(id: string) {
    autoSnapRef.current = true;
    setRules((prev) => prev.filter((r) => r.id !== id));
    setPositions((prev) => {
      const next = { ...prev };
      delete next[`rule:${id}`];
      return next;
    });
    if (selectedNode.kind === "rule" && selectedNode.id === id) {
      setSelectedNode({ kind: "market" });
    }
  }

  function handleCanvasDrop(e: React.DragEvent) {
    e.preventDefault();
    setCanvasDragActive(false);

    const subIdRaw = e.dataTransfer.getData(DRAG_SUB_MIME);
    if (subIdRaw) {
      const subItem = strategies.find((s) => s.id === Number(subIdRaw));
      if (subItem) addSubStrategyToTree(subItem);
      return;
    }

    const optId = e.dataTransfer.getData(DRAG_MIME);
    const opt = FIVE_FUNCTIONAL_NODES.find((p) => p.id === optId);
    if (!opt) return;

    addFunctionalNode(opt);
  }

  const hasExecutableNodes = Boolean(
    activeJcPreset || subStrategies.length > 0 || entryRules.length > 0 || shortEntryRules.length > 0
  );

  const summaryText = useMemo(() => {
    const joiner = logic === "AND" ? " Y " : " O ";
    const parts: string[] = [];
    if (activeJcPreset) parts.push(`[${activeJcPreset.tag}] ${activeJcPreset.shortName}`);
    if (subStrategies.length > 0) {
      parts.push(`Árbol: ${subStrategies.map((s) => s.name || `#${s.strategyId}`).join(joiner)}`);
    }
    if (entryRules.length > 0) parts.push(`BUY: ${entryRules.map(formatRuleShort).join(joiner)}`);
    if (shortEntryRules.length > 0) parts.push(`SELL: ${shortEntryRules.map(formatRuleShort).join(joiner)}`);
    if (exitRules.length > 0) parts.push(`Sale: ${exitRules.map(formatRuleShort).join(joiner)}`);
    return `${formatMarketPair(symbol)} (${interval}) · ${parts.join(" · ") || "Configuración personalizada"}`;
  }, [activeJcPreset, subStrategies, entryRules, shortEntryRules, exitRules, logic, symbol, interval]);

  function compilePayload(): BuiltBotPayload {
    const indicators: Record<string, unknown> = {};
    if (usedIndicators.rsi) {
      indicators.rsi = { period: Math.round(posNum(params.rsiPeriod, 14)), oversold: 30, overbought: 70 };
    }
    if (usedIndicators.ema) {
      indicators.ema = { fast: Math.round(posNum(params.emaFast, 9)), slow: Math.round(posNum(params.emaSlow, 21)) };
    }
    if (usedIndicators.sma) {
      indicators.sma = { period: Math.round(posNum(params.smaPeriod, 50)) };
    }
    if (usedIndicators.macd) {
      indicators.macd = {
        fast: Math.round(posNum(params.macdFast, 12)),
        slow: Math.round(posNum(params.macdSlow, 26)),
        signal: Math.round(posNum(params.macdSignal, 9)),
      };
    }
    if (usedIndicators.bollinger) {
      indicators.bollinger = { period: Math.round(posNum(params.bbPeriod, 20)), stdDev: posNum(params.bbStdDev, 2) };
    }
    if (usedIndicators.structure) {
      indicators.structure = { period: Math.round(posNum(params.structurePeriod, 20)) };
    }
    if (usedIndicators.atr) {
      indicators.atr = { period: Math.round(posNum(params.atrPeriod, 14)) };
    }
    if (usedIndicators.volume) {
      indicators.volume = { period: Math.round(posNum(params.volumePeriod, 20)) };
    }
    if (usedIndicators.htf) {
      indicators.htf = { interval: params.htfInterval || "1h" };
    }

    const toCondition = (b: RuleBlock) => ({
      indicator: b.indicator,
      operator: b.operator,
      value: b.targetType === "indicator" ? b.compareIndicator : anyNum(b.numberValue, 0),
    });

    const computedType =
      subStrategies.length > 0
        ? "thought_tree"
        : activeJcPreset
          ? "jc_academy"
          : "indicator_combination";

    const hasCustomRisk =
      !activeJcPreset &&
      (customRisk.mode !== "pct" ||
        Number(customRisk.breakEvenTriggerPips) > 0 ||
        Number(customRisk.trailingTriggerPips) > 0 ||
        Number(customRisk.dailyQuota) > 0 ||
        Number(customRisk.maxConsecutiveLosses) > 0 ||
        Number(customRisk.cooldownAfterSlMin) > 0 ||
        customRisk.orderType === "limit");

    const riskConfigPayload = hasCustomRisk
      ? {
          mode: customRisk.mode,
          pipSize: posNum(customRisk.pipSize, Number(suggestPipSize(symbol)) || 1),
          slPips: posNum(customRisk.slPips, 30),
          tpPips: Math.max(0, anyNum(customRisk.tpPips, 60)),
          rrRatio: posNum(customRisk.rrRatio, 2),
          breakEvenTriggerPips: Math.max(0, anyNum(customRisk.breakEvenTriggerPips, 0)),
          breakEvenOffsetPips: Math.max(0, anyNum(customRisk.breakEvenOffsetPips, 0)),
          trailingTriggerPips: Math.max(0, anyNum(customRisk.trailingTriggerPips, 0)),
          trailingStepPips: posNum(customRisk.trailingStepPips, 20),
          dailyQuota: Math.max(0, Math.round(anyNum(customRisk.dailyQuota, 0))),
          maxConsecutiveLosses: Math.max(0, Math.round(anyNum(customRisk.maxConsecutiveLosses, 0))),
          cooldownAfterSlMin: Math.max(0, Math.round(anyNum(customRisk.cooldownAfterSlMin, 0))),
          orderType: customRisk.orderType,
        }
      : undefined;

    const config: Record<string, unknown> = {
      type: computedType,
      broker,
      symbol,
      interval,
      direction,
      quantity: posNum(quantity, activeJcPreset?.defaultQuantity ?? (broker === "mt5" ? 0.1 : 0.001)),
      ...(activeJcPreset
        ? {}
        : {
            stop_loss_pct: posNum(stopLoss, 2),
            take_profit_pct: anyNum(takeProfit, 4),
            ...(riskConfigPayload ? { riskConfig: riskConfigPayload } : {}),
          }),
      logic,
      indicators,
      entryConditions: entryRules.map(toCondition),
      ...(shortEntryRules.length > 0
        ? { shortEntryConditions: shortEntryRules.map(toCondition) }
        : {}),
      exitConditions: exitRules.map(toCondition),
      brokerAccountId: brokerAccountId ? Number(brokerAccountId) : null,
      ...(activeJcPreset
        ? {
            jcPreset: activeJcPreset.id,
            jcParams: { ...activeJcPreset.defaultParams, ...jcParams },
          }
        : {}),
      ...(subStrategies.length > 0 ? { subStrategies } : {}),
      timeFilter: useSchedule
        ? {
            windows: scheduleWindows,
            activeHours: scheduleWindows.map((w) => ({
              start: Math.max(0, Math.min(23, Number((w.start || "08:00").split(":")[0]) || 0)),
              end: Math.max(1, Math.min(24, Number((w.end || "16:00").split(":")[0]) || 24)),
            })),
            activeDays,
            timezone: scheduleTimezone,
            autoCloseAt: autoCloseAt.trim() || null,
            maxTradeDurationMin:
              maxTradeDurationMin && Number(maxTradeDurationMin) > 0
                ? Math.round(Number(maxTradeDurationMin))
                : null,
          }
        : null,
    };

    return {
      editingId,
      name: name.trim() || `Bot ${formatMarketPair(symbol)}`,
      description: description.trim() || summaryText,
      broker,
      symbol,
      interval,
      config,
    };
  }

  async function handleSaveAsCopy() {
    if (!hasExecutableNodes) return;
    const base = compilePayload();
    const copyPayload: BuiltBotPayload = {
      ...base,
      editingId: null,
      name: `${base.name} (Copia)`,
    };
    const saved = await onSave(copyPayload);
    if (saved) {
      setEditingId(saved.id);
      setName(saved.name);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!hasExecutableNodes) return;
    const saved = await onSave(compilePayload());
    if (saved) setEditingId(saved.id);
  }

  const flatInput =
    "mt-1 w-full border-b border-white/15 bg-transparent py-1.5 text-xs font-medium text-white outline-none focus:border-gold";
  const flatSelect =
    "mt-1 w-full appearance-none border-b border-white/15 bg-transparent py-1.5 text-xs font-medium text-white outline-none focus:border-gold [color-scheme:dark]";

  // ── VISTA 1: MENÚ PREVIO DE ÁRBOLES DE PENSAMIENTO Y ESTRATEGIAS ──
  if (viewMode === "hub") {
    return (
      <div className="h-full w-full overflow-y-auto bg-[#050608] text-white">
        <div className="mx-auto flex w-full max-w-[1720px] flex-col space-y-8 px-6 py-8 sm:px-10">
          {/* Header */}
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.22em] text-gold">
                <span className="h-1.5 w-1.5 rounded-full bg-gold" />
                <span>Orion · Árboles de pensamiento</span>
              </div>
              <h1 className="text-3xl font-light tracking-tight text-white sm:text-4xl">
                Tus estrategias y árboles
              </h1>
              <p className="max-w-2xl text-sm font-light text-zinc-400">
                Elige un árbol ya creado para abrir su gráfica interactiva y editarlo, o crea nuevos árboles independientes combinando tus estrategias e indicadores.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => startNewStrategy(false)}
                className="inline-flex items-center gap-2 rounded-xl border border-white/12 bg-white/[0.04] px-4 py-2.5 text-xs font-semibold text-zinc-200 backdrop-blur-xl transition hover:border-white/25 hover:bg-white/[0.08] hover:text-white"
              >
                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14M5 12h14" />
                </svg>
                <span>Nueva estrategia</span>
              </button>
              <button
                type="button"
                onClick={() => startNewStrategy(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-gold px-4 py-2.5 text-xs font-bold text-black shadow-[0_0_24px_rgba(20,184,166,0.3)] transition hover:bg-gold-light"
              >
                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2}>
                  <circle cx="6" cy="6" r="2.5" />
                  <circle cx="18" cy="18" r="2.5" />
                  <circle cx="18" cy="6" r="2.5" />
                  <path strokeLinecap="round" d="M6 8.5v7a2.5 2.5 0 002.5 2.5h7M6 8.5c0 2.5 2 3.5 5 3.5h4.5a2.5 2.5 0 002.5-2.5v-1" />
                </svg>
                <span>Nuevo árbol de pensamiento</span>
              </button>
            </div>
          </div>

          {/* Buscador + Filtros */}
          <div className="flex flex-col gap-3 border-b border-white/[0.08] pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-md">
              <svg
                className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input
                type="text"
                value={hubSearch}
                onChange={(e) => setHubSearch(e.target.value)}
                placeholder="Buscar árbol, estrategia, símbolo o tag..."
                className="w-full rounded-xl border border-white/10 bg-white/[0.03] py-2.5 pl-10 pr-8 text-xs text-white placeholder:text-zinc-500 outline-none transition focus:border-gold/50 focus:bg-white/[0.05]"
              />
              {hubSearch && (
                <button
                  type="button"
                  onClick={() => setHubSearch("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white"
                  aria-label="Limpiar búsqueda"
                >
                  ×
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: "all", label: "Todos", count: hubCounts.total },
                  { id: "trees", label: "Árboles", count: hubCounts.trees },
                  { id: "single", label: "Estrategias", count: hubCounts.single },
                  { id: "active", label: "Activas 24/7", count: hubCounts.active },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setHubFilter(f.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                    hubFilter === f.id
                      ? "border-gold/45 bg-gold/12 text-gold"
                      : "border-white/[0.08] bg-white/[0.02] text-zinc-400 hover:border-white/20 hover:text-white"
                  }`}
                >
                  <span>{f.label}</span>
                  <span className="font-mono text-[10px] opacity-75">{f.count}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Grid de Árboles y Estrategias */}
          {loadingStrategies ? (
            <div className="grid gap-3.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="h-44 animate-pulse rounded-[18px] border border-white/[0.06] bg-white/[0.02]"
                />
              ))}
            </div>
          ) : (
            <div className="grid gap-3.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
              {hubStrategies.map((st) => {
                const cfg = (st.config || {}) as unknown as Record<string, unknown>;
                const brokerKey = String(cfg.broker || "mt5").toLowerCase();
                const jcPreset = cfg.jcPreset ? getJcPresetClient(String(cfg.jcPreset)) : undefined;
                const subList = Array.isArray(cfg.subStrategies) ? cfg.subStrategies : [];
                const entryCount = Array.isArray(cfg.entryConditions) ? cfg.entryConditions.length : 0;
                const exitCount = Array.isArray(cfg.exitConditions) ? cfg.exitConditions.length : 0;
                const isTree = cfg.type === "thought_tree" || subList.length > 0;
                const accentHex = st.isActive ? "#10b981" : isTree ? "#818cf8" : "#14b8a6";

                return (
                  <div
                    key={`hub-${st.id}`}
                    onDoubleClick={(e) => {
                      if ((e.target as HTMLElement).closest("button")) return;
                      loadStrategyToCanvas(st);
                    }}
                    title="Doble clic para abrir en la gráfica"
                    className={`group relative flex cursor-pointer select-none flex-col justify-between overflow-hidden rounded-[18px] border p-4 backdrop-blur-2xl transition-all duration-200 hover:-translate-y-0.5 ${
                      st.isActive
                        ? "border-emerald-500/35 bg-[#0a0c0b]/95 shadow-[0_12px_32px_rgba(0,0,0,0.65)]"
                        : isTree
                          ? "border-indigo-500/25 bg-[#0a0a10]/90 hover:border-indigo-400/45"
                          : "border-white/[0.08] bg-[#0a0a0a]/90 hover:border-white/20 hover:bg-[#0d0d10]"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-6 top-0 h-px opacity-75 transition-opacity group-hover:opacity-100"
                      style={{
                        background: `linear-gradient(90deg, transparent, ${accentHex}88, transparent)`,
                      }}
                    />

                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex min-w-0 items-center gap-1">
                          <span
                            className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-zinc-300"
                            title={brokerKey.toUpperCase()}
                          >
                            <PlatformLogo id={brokerKey} className="h-3 w-3 shrink-0" />
                            <span>{brokerKey.toUpperCase()}</span>
                          </span>
                          {jcPreset ? (
                            <span className="truncate rounded-md bg-gold/15 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-gold">
                              {jcPreset.tag}
                            </span>
                          ) : isTree ? (
                            <span className="truncate rounded-md bg-indigo-500/20 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-indigo-300">
                              ÁRBOL · {subList.length}
                            </span>
                          ) : (
                            <span className="truncate rounded-md bg-white/[0.06] px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-zinc-400">
                              ESTR.
                            </span>
                          )}
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={st.isActive}
                            onClick={() => {
                              const turningOn = !st.isActive;
                              void onToggleStrategy(st).then(() => {
                                if (turningOn) setLiveMonitorId(st.id);
                              });
                            }}
                            title={st.isActive ? "Activa 24/7 — clic para pausar" : "En pausa — clic para activar 24/7"}
                            className={`relative h-[18px] w-8 rounded-full transition-colors ${
                              st.isActive ? "bg-emerald-500" : "bg-zinc-700"
                            }`}
                          >
                            <span
                              className={`block h-3 w-3 rounded-full bg-white transition-transform ${
                                st.isActive ? "translate-x-[17px]" : "translate-x-[3px]"
                              }`}
                            />
                          </button>
                        </div>
                      </div>

                      <div>
                        <h3 className="truncate text-[14px] font-medium tracking-tight text-white group-hover:text-gold transition">
                          {st.name}
                        </h3>
                        <div className="mt-1 flex items-center gap-1.5 font-mono text-[10.5px] text-zinc-500">
                          <span className="text-zinc-300">{formatMarketPair(String(cfg.symbol || "BTCUSDT"))}</span>
                          <span>·</span>
                          <span>{String(cfg.interval || "15m")}</span>
                          {st.isActive && (
                            <>
                              <span>·</span>
                              <span className="text-emerald-400">Activa</span>
                            </>
                          )}
                          {!st.isActive && (entryCount > 0 || exitCount > 0) && (
                            <>
                              <span>·</span>
                              <span>{entryCount + exitCount} reglas</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center gap-1.5 border-t border-white/[0.06] pt-2.5">
                      <button
                        type="button"
                        onClick={() => loadStrategyToCanvas(st)}
                        className="flex-1 rounded-xl bg-white/[0.08] py-1.5 text-[11.5px] font-semibold text-white transition hover:bg-gold hover:text-black"
                      >
                        Abrir gráfica
                      </button>
                      <button
                        type="button"
                        onClick={() => setLiveMonitorId(st.id)}
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition ${
                          st.isActive
                            ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                            : "border-white/10 bg-white/[0.03] text-zinc-400 hover:border-white/25 hover:text-white"
                        }`}
                        title="Ver operaciones en tiempo real"
                        aria-label="Ver operaciones en tiempo real"
                      >
                        <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void duplicateFromHub(st)}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-zinc-400 transition hover:border-white/25 hover:text-white disabled:opacity-40"
                        title="Duplicar árbol / estrategia"
                        aria-label="Duplicar"
                      >
                        <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
                          <rect x="9" y="9" width="11" height="11" rx="2" />
                          <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void onDeleteStrategy(st).then(() => {
                            if (editingId === st.id) setEditingId(null);
                          });
                        }}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-zinc-500 transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-400"
                        title="Eliminar"
                        aria-label="Eliminar"
                      >
                        <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M3 6h18M8 6V4h8v2m-9 0l1 14h8l1-14" />
                        </svg>
                      </button>
                    </div>
                  </div>
                );
              })}

              {/* Tarjeta fantasma para crear un nuevo árbol */}
              <button
                type="button"
                onClick={() => startNewStrategy(true)}
                className="group flex min-h-[164px] flex-col items-center justify-center gap-2.5 rounded-[18px] border border-dashed border-white/15 bg-white/[0.015] p-4 text-center transition hover:border-gold/50 hover:bg-gold/[0.04]"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/12 bg-white/[0.04] text-zinc-300 transition group-hover:border-gold/50 group-hover:bg-gold/15 group-hover:text-gold">
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14M5 12h14" />
                  </svg>
                </span>
                <div>
                  <div className="text-xs font-semibold text-zinc-200 group-hover:text-white">
                    Crear nuevo árbol
                  </div>
                  <div className="mt-0.5 text-[10.5px] leading-snug text-zinc-500">
                    Combina estrategias e indicadores
                  </div>
                </div>
              </button>
            </div>
          )}
        </div>
        <LiveBotMonitorModal
          strategy={liveMonitorStrategy}
          onClose={() => setLiveMonitorId(null)}
          onToggleStrategy={onToggleStrategy}
        />
      </div>
    );
  }

  // ── VISTA 2: GRÁFICA INTERACTIVA DEL ÁRBOL DE PENSAMIENTO ──
  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      ref={canvasRef}
      onClick={(e) => {
        if (quickAddMenu && !(e.target as HTMLElement).closest("[data-quick-add]")) {
          setQuickAddMenu(null);
        }
      }}
      onDragOver={(e) => {
        if (
          !e.dataTransfer.types.includes(DRAG_MIME) &&
          !e.dataTransfer.types.includes(DRAG_SUB_MIME)
        )
          return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
        if (!canvasDragActive) setCanvasDragActive(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
        setCanvasDragActive(false);
      }}
      onDrop={handleCanvasDrop}
      style={{
        backgroundImage: "radial-gradient(rgba(255,255,255,0.09) 1px, transparent 1px)",
        backgroundSize: "24px 24px",
      }}
      className={`relative h-full w-full select-none overflow-hidden bg-[#06070b] text-white transition-colors ${
        canvasDragActive ? "bg-gold/[0.03]" : ""
      }`}
    >
      {/* FLOATING MINIMAL TOP BAR */}
      <div className="pointer-events-none absolute inset-x-4 top-3 z-30 flex flex-wrap items-center justify-between gap-3">
        {/* Left: Back to Hub + Bot Name */}
        <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-white/10 bg-[#0b0c12]/90 px-3 py-1.5 backdrop-blur-xl">
          <button
            type="button"
            onClick={() => {
              setQuickAddMenu(null);
              setViewMode("hub");
            }}
            className="inline-flex items-center gap-1.5 rounded-lg px-1.5 py-0.5 text-[11px] font-semibold text-zinc-400 transition hover:bg-white/[0.06] hover:text-white"
            title="Volver al menú de árboles"
          >
            <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 18l-6-6 6-6" />
            </svg>
            <span>Árboles</span>
          </button>
          <span className="h-3.5 w-px bg-white/10" />
          <span className="h-2 w-2 rounded-full bg-gold" />
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nombre del árbol o estrategia..."
            className="w-40 bg-transparent text-xs font-bold text-white outline-none placeholder:text-zinc-500 sm:w-56"
          />
          {editingId && (
            <span className="rounded bg-gold/15 px-1.5 py-0.5 font-mono text-[9px] font-bold text-gold">
              #{editingId}
            </span>
          )}
          {useSchedule && (
            <button
              type="button"
              onClick={() => {
                selectNodeAndTab({ kind: "schedule" });
                setRightMode("edit");
                setPanelOpen(true);
              }}
              className={`ml-1 hidden items-center gap-1.5 rounded-lg border px-2 py-0.5 font-mono text-[10px] font-semibold transition sm:inline-flex ${
                liveSchedule.inSession
                  ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-300 hover:bg-emerald-500/20"
                  : "border-sky-500/30 bg-sky-500/10 text-sky-300 hover:bg-sky-500/20"
              }`}
              title="Abrir cronómetro y sesiones"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  liveSchedule.inSession ? "bg-emerald-400 animate-pulse" : "bg-sky-400"
                }`}
              />
              <span>
                {liveSchedule.inSession ? "En sesión" : liveSchedule.countdownLabel}{" "}
                {liveSchedule.countdownText}
              </span>
            </button>
          )}
        </div>

        {/* Right: Backtest + Save (rest of controls live in the icon rail) */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            disabled={backtesting || !hasExecutableNodes || subStrategies.length > 0}
            onClick={() => void onBacktest(compilePayload())}
            className="rounded-xl border border-white/10 bg-[#0b0c12]/90 px-3 py-1.5 text-xs font-semibold text-zinc-200 backdrop-blur-xl transition hover:border-gold/40 hover:text-gold disabled:opacity-35"
          >
            {backtesting ? "Probando..." : "Backtest"}
          </button>
          <button
            type="submit"
            disabled={saving || !hasExecutableNodes}
            className="rounded-xl bg-gold px-4 py-1.5 text-xs font-bold text-black shadow-[0_0_20px_rgba(20,184,166,0.3)] transition hover:bg-gold-light disabled:opacity-40"
          >
            {saving ? "Guardando..." : editingId ? "Actualizar" : "Guardar"}
          </button>
        </div>
      </div>

      {/* FLOATING BACKTEST RESULT PILL (only when a backtest ran) */}
      {backtest && (
        <div className="absolute right-4 top-16 z-30 flex flex-wrap items-center gap-4 rounded-xl border border-gold/30 bg-[#0b0c12]/92 px-4 py-2 text-xs backdrop-blur-xl shadow-xl">
          <span className="font-mono font-bold text-gold">
            {formatMarketPair(backtest.symbol)} · {backtest.interval}
          </span>
          <span className="text-zinc-400">
            Trades: <strong className="font-mono text-white">{backtest.trades.length}</strong>
          </span>
          <span className="text-zinc-400">
            Win: <strong className="font-mono text-white">{backtest.winRate}%</strong>
          </span>
          {backtest.profitFactor != null && (
            <span className="text-zinc-400">
              PF: <strong className="font-mono text-white">{backtest.profitFactor}</strong>
            </span>
          )}
          <span className="text-zinc-400">
            PnL:{" "}
            <strong
              className={`font-mono ${
                Number(backtest.totalPnlPct) >= 0 ? "text-emerald-400" : "text-red-400"
              }`}
            >
              {Number(backtest.totalPnlPct) >= 0 ? "+" : ""}
              {backtest.totalPnlPct}%
            </strong>
          </span>
          <span className="text-zinc-400">
            DD: <strong className="font-mono text-red-400">-{Math.abs(Number(backtest.maxDrawdownPct))}%</strong>
          </span>
          {backtest.avgDurationMin != null && backtest.trades.length > 0 && (
            <span className="text-zinc-400">
              Dur: <strong className="font-mono text-sky-300">{backtest.avgDurationMin}m</strong>
            </span>
          )}
          {backtest.bestHour && (
            <span className="text-zinc-400">
              Mejor hora: <strong className="font-mono text-gold">{backtest.bestHour}</strong>
            </span>
          )}
          <button
            type="button"
            onClick={onClearBacktest}
            className="text-zinc-500 hover:text-white"
            aria-label="Cerrar resultado"
          >
            ×
          </button>
        </div>
      )}

      {/* DROP HINT */}
      {canvasDragActive && (
        <div className="pointer-events-none absolute left-1/2 top-16 z-30 -translate-x-1/2 rounded-full border border-gold/50 bg-black/85 px-4 py-1 text-xs font-semibold text-gold">
          Suelta aquí para agregar el nodo
        </div>
      )}

      {/* FULL-SCREEN SVG CURVED CABLES */}
      <svg className="pointer-events-none absolute inset-0 h-full w-full">
        {orderedNodes.slice(0, -1).map((fromNode, idx) => {
          const toNode = orderedNodes[idx + 1];
          const p1 = positions[fromNode.key];
          const p2 = positions[toNode.key];
          if (!p1 || !p2) return null;

          const x1 = p1.x + NODE_W / 2;
          const y1 = p1.y + NODE_H;
          const x2 = p2.x + NODE_W / 2;
          const y2 = p2.y;
          const dy = Math.max(36, Math.abs(y2 - y1) * 0.55);
          const pathD = `M ${x1} ${y1} C ${x1} ${y1 + dy}, ${x2} ${y2 - dy}, ${x2} ${y2}`;

          const stroke =
            toNode.tone === "emerald"
              ? "rgba(52,211,153,0.6)"
              : toNode.tone === "amber"
                ? "rgba(251,191,36,0.62)"
                : toNode.tone === "red"
                  ? "rgba(248,113,113,0.6)"
                  : toNode.tone === "sky"
                    ? "rgba(56,189,248,0.6)"
                    : toNode.tone === "violet"
                      ? "rgba(129,140,248,0.65)"
                      : "rgba(20,184,166,0.6)";

          return (
            <path
              key={`${fromNode.key}->${toNode.key}`}
              d={pathD}
              fill="none"
              stroke={stroke}
              strokeWidth={2}
            />
          );
        })}
      </svg>

      {/* FREE-FORM DRAGGABLE NODES ON FULL SCREEN */}
      {orderedNodes.map((node, idx) => {
        const pos = positions[node.key] || { x: 260, y: 78 + idx * 114 };
        const isSelected =
          (node.select.kind === "market" && selectedNode.kind === "market") ||
          (node.select.kind === "schedule" && selectedNode.kind === "schedule") ||
          (node.select.kind === "risk" && selectedNode.kind === "risk") ||
          (node.select.kind === "jc_engine" && selectedNode.kind === "jc_engine") ||
          (node.select.kind === "jc_exit" && selectedNode.kind === "jc_exit") ||
          (node.select.kind === "sub" &&
            selectedNode.kind === "sub" &&
            node.select.strategyId === selectedNode.strategyId) ||
          (node.select.kind === "rule" &&
            selectedNode.kind === "rule" &&
            node.select.id === selectedNode.id);

        const toneStyles = {
          gold: {
            ring: isSelected
              ? "border-gold bg-[#081616] shadow-[0_0_26px_rgba(20,184,166,0.28)]"
              : "border-gold/35 bg-[#0c0d12]/95 hover:border-gold/75",
            dot: "bg-gold",
            badge: "text-gold",
          },
          emerald: {
            ring: isSelected
              ? "border-emerald-400 bg-[#0b1511] shadow-[0_0_26px_rgba(52,211,153,0.24)]"
              : "border-emerald-500/35 bg-[#0c0d12]/95 hover:border-emerald-400/75",
            dot: "bg-emerald-400",
            badge: "text-emerald-400",
          },
          amber: {
            ring: isSelected
              ? "border-amber-400 bg-[#18130a] shadow-[0_0_26px_rgba(251,191,36,0.24)]"
              : "border-amber-500/35 bg-[#0c0d12]/95 hover:border-amber-400/75",
            dot: "bg-amber-400",
            badge: "text-amber-400",
          },
          red: {
            ring: isSelected
              ? "border-red-400 bg-[#170c0d] shadow-[0_0_26px_rgba(248,113,113,0.24)]"
              : "border-red-500/35 bg-[#0c0d12]/95 hover:border-red-400/75",
            dot: "bg-red-400",
            badge: "text-red-400",
          },
          sky: {
            ring: isSelected
              ? "border-sky-400 bg-[#0b131a] shadow-[0_0_26px_rgba(56,189,248,0.24)]"
              : "border-sky-500/35 bg-[#0c0d12]/95 hover:border-sky-400/75",
            dot: "bg-sky-400",
            badge: "text-sky-400",
          },
          violet: {
            ring: isSelected
              ? "border-indigo-400 bg-[#0e1020] shadow-[0_0_26px_rgba(129,140,248,0.28)]"
              : "border-indigo-500/40 bg-[#0c0d14]/95 hover:border-indigo-400/75",
            dot: "bg-indigo-400",
            badge: "text-indigo-300",
          },
        }[node.tone];

        return (
          <div
            key={node.key}
            style={{
              left: `${pos.x}px`,
              top: `${pos.y}px`,
              width: `${NODE_W}px`,
              height: `${NODE_H}px`,
            }}
            onPointerDown={(e) => {
              if ((e.target as HTMLElement).closest("button")) return;
              e.preventDefault();
              dragRef.current = {
                key: node.key,
                startClientX: e.clientX,
                startClientY: e.clientY,
                origX: pos.x,
                origY: pos.y,
                moved: false,
              };
              selectNodeAndTab(node.select);
              setRightMode("edit");
              setPanelOpen(true);
            }}
            className={`group absolute z-10 flex cursor-grab flex-col justify-center rounded-2xl border px-4 py-2.5 transition-shadow active:cursor-grabbing ${toneStyles.ring}`}
          >
            {idx > 0 && (
              <span
                className={`absolute -top-1.5 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rounded-full border-2 border-[#06070b] ${toneStyles.dot}`}
              />
            )}

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className={`h-1.5 w-1.5 rounded-full ${toneStyles.dot}`} />
                <span
                  className={`font-mono text-[9px] font-bold uppercase tracking-widest ${toneStyles.badge}`}
                >
                  {node.badge}
                </span>
              </div>

              {node.removable && node.onRemove && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    node.onRemove?.();
                  }}
                  className="flex h-5 w-5 items-center justify-center rounded text-xs text-zinc-500 transition hover:bg-red-500/15 hover:text-red-400"
                  title="Eliminar nodo"
                  aria-label="Eliminar nodo"
                >
                  ×
                </button>
              )}
            </div>

            <div className="mt-1 truncate font-mono text-xs font-bold text-white">{node.title}</div>
            <div className="mt-0.5 truncate text-[10px] text-zinc-500">{node.subtitle}</div>

            {idx < orderedNodes.length - 1 && (
              <span
                className={`absolute -bottom-1.5 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rounded-full border-2 border-[#06070b] ${toneStyles.dot}`}
              />
            )}
          </div>
        );
      })}

      {/* BOTONES + DIRECTOS SOBRE CADA CONEXIÓN DE LA GRÁFICA */}
      {orderedNodes.slice(0, -1).map((fromNode, idx) => {
        const toNode = orderedNodes[idx + 1];
        const p1 = positions[fromNode.key];
        const p2 = positions[toNode.key];
        if (!p1 || !p2) return null;
        const midX = Math.round((p1.x + p2.x) / 2 + NODE_W / 2);
        const midY = Math.round((p1.y + NODE_H + p2.y) / 2);

        return (
          <button
            key={`plus-${fromNode.key}-${toNode.key}`}
            type="button"
            data-quick-add="true"
            onClick={(e) => {
              e.stopPropagation();
              setQuickAddSearch("");
              setQuickAddMenu({ x: midX, y: midY });
            }}
            style={{ left: `${midX - 13}px`, top: `${midY - 13}px` }}
            className="absolute z-20 flex h-[26px] w-[26px] items-center justify-center rounded-full border border-gold/55 bg-[#0a0c12]/95 text-gold shadow-[0_0_16px_rgba(20,184,166,0.3)] transition hover:scale-110 hover:bg-gold hover:text-black"
            title="Agregar indicador o estrategia aquí"
            aria-label="Agregar nodo en la gráfica"
          >
            <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14M5 12h14" />
            </svg>
          </button>
        );
      })}

      {/* BOTÓN + PRINCIPAL FLOTANTE EN LA GRÁFICA (DEBATO DEL ÚLTIMO NODO) */}
      {(() => {
        const lastNode = orderedNodes[orderedNodes.length - 1];
        const lastPos = lastNode ? positions[lastNode.key] : null;
        if (!lastPos) return null;
        const btnX = Math.round(lastPos.x + NODE_W / 2);
        const btnY = Math.round(lastPos.y + NODE_H + 28);
        return (
          <button
            type="button"
            data-quick-add="true"
            onClick={(e) => {
              e.stopPropagation();
              setQuickAddSearch("");
              setQuickAddMenu({ x: btnX, y: btnY });
            }}
            style={{ left: `${btnX - 18}px`, top: `${btnY - 18}px` }}
            className="absolute z-20 flex h-9 w-9 items-center justify-center rounded-full border border-gold/60 bg-gold/15 text-gold backdrop-blur-xl shadow-[0_0_24px_rgba(20,184,166,0.35)] transition hover:scale-110 hover:bg-gold hover:text-black"
            title="Agregar indicador o estrategia al árbol"
            aria-label="Agregar al árbol"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14M5 12h14" />
            </svg>
          </button>
        );
      })()}

      {/* MENÚ FLOTANTE RÁPIDO AL PULSAR + EN LA GRÁFICA */}
      {quickAddMenu && (() => {
        const rect = canvasRef.current?.getBoundingClientRect();
        const maxLeft = Math.max(16, (rect?.width || 1000) - 310);
        const maxTop = Math.max(64, (rect?.height || 680) - 380);
        const left = Math.min(maxLeft, Math.max(16, quickAddMenu.x + 18));
        const top = Math.min(maxTop, Math.max(64, quickAddMenu.y - 40));
        const q = quickAddSearch.trim().toLowerCase();

        const filteredBase = FIVE_FUNCTIONAL_NODES.filter(
          (o) => !q || `${o.label} ${o.formula}`.toLowerCase().includes(q)
        );
        const filteredSubs = composableStrategies.filter((st) => {
          if (!q) return true;
          const c = (st.config || {}) as unknown as Record<string, unknown>;
          return `${st.name} ${String(c.symbol || "")} ${String(c.jcPreset || "")}`.toLowerCase().includes(q);
        });

        return (
          <div
            data-quick-add="true"
            style={{ left: `${left}px`, top: `${top}px` }}
            className="absolute z-40 flex max-h-[370px] w-[285px] flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0b0d14]/96 shadow-[0_24px_64px_rgba(0,0,0,0.85)] backdrop-blur-2xl"
          >
            <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] px-3 py-2.5">
              <span className="text-[10px] font-bold uppercase tracking-widest text-gold">
                Agregar a la gráfica
              </span>
              <button
                type="button"
                onClick={() => setQuickAddMenu(null)}
                className="text-xs text-zinc-500 hover:text-white"
                aria-label="Cerrar"
              >
                ×
              </button>
            </div>

            <div className="border-b border-white/[0.06] px-3 py-2">
              <input
                type="text"
                autoFocus
                value={quickAddSearch}
                onChange={(e) => setQuickAddSearch(e.target.value)}
                placeholder="Buscar indicador o estrategia..."
                className="w-full rounded-lg border border-white/10 bg-black/50 px-2.5 py-1.5 text-[11px] text-white placeholder:text-zinc-500 outline-none focus:border-gold"
              />
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto scrollbar-none p-2.5 space-y-3">
              {filteredBase.length > 0 && (
                <div className="space-y-1">
                  <div className="px-1 text-[9px] font-bold uppercase tracking-widest text-zinc-500">
                    Indicadores y Horario
                  </div>
                  {filteredBase.map((opt) => (
                    <button
                      key={`qa-${opt.id}`}
                      type="button"
                      onClick={() => {
                        addFunctionalNode(opt);
                        setQuickAddMenu(null);
                      }}
                      className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left transition hover:bg-white/[0.06]"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-zinc-100">{opt.label}</div>
                        <div className="font-mono text-[10px] text-zinc-500">{opt.formula}</div>
                      </div>
                      <span className="text-xs font-bold text-gold">+</span>
                    </button>
                  ))}
                </div>
              )}

              <div className="space-y-1 border-t border-white/[0.06] pt-2">
                <div className="px-1 text-[9px] font-bold uppercase tracking-widest text-indigo-300">
                  Mis estrategias ({filteredSubs.length})
                </div>
                {filteredSubs.length === 0 ? (
                  <p className="px-1 py-1 text-[11px] text-zinc-500">
                    Sin otras estrategias guardadas.
                  </p>
                ) : (
                  filteredSubs.map((st) => {
                    const c = (st.config || {}) as unknown as Record<string, unknown>;
                    const jcTag = c.jcPreset ? getJcPresetClient(String(c.jcPreset))?.tag : null;
                    const already = subStrategies.some((s) => s.strategyId === st.id);
                    return (
                      <button
                        key={`qa-sub-${st.id}`}
                        type="button"
                        onClick={() => {
                          addSubStrategyToTree(st);
                          setQuickAddMenu(null);
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition hover:bg-indigo-500/12"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            {jcTag && (
                              <span className="rounded bg-gold/15 px-1 py-0.5 font-mono text-[8px] font-bold text-gold">
                                {jcTag}
                              </span>
                            )}
                            <span className="truncate text-xs font-semibold text-white">
                              {st.name}
                            </span>
                          </div>
                          <div className="font-mono text-[10px] text-zinc-500">
                            {formatMarketPair(String(c.symbol || "BTCUSDT"))} · {String(c.interval || "15m")}
                          </div>
                        </div>
                        <span className="shrink-0 text-[10px] font-bold text-indigo-300">
                          {already ? "En árbol" : "+"}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* BARRA IZQUIERDA DE ICONOS FLOTANTE */}
      <nav
        aria-label="Herramientas del árbol"
        className="absolute left-3 top-1/2 z-30 flex -translate-y-1/2 flex-col items-center gap-1 rounded-2xl border border-white/12 bg-[#0a0b10]/94 p-1.5 shadow-[0_18px_52px_rgba(0,0,0,0.85)] backdrop-blur-2xl"
      >
        {/* 1. Menú de árboles (Hub) */}
        <button
          type="button"
          onClick={() => {
            setQuickAddMenu(null);
            setViewMode("hub");
          }}
          className="group relative flex h-8 w-8 items-center justify-center rounded-xl text-zinc-400 transition hover:bg-white/[0.08] hover:text-white"
          aria-label="Menú de árboles"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
            <rect x="3" y="3" width="7" height="7" rx="1.5" />
            <rect x="14" y="3" width="7" height="7" rx="1.5" />
            <rect x="3" y="14" width="7" height="7" rx="1.5" />
            <rect x="14" y="14" width="7" height="7" rx="1.5" />
          </svg>
          <span className="pointer-events-none absolute left-full top-1/2 ml-2.5 -translate-y-1/2 translate-x-1 whitespace-nowrap rounded-lg border border-white/12 bg-[#0d0f16]/95 px-2.5 py-1 text-[11px] font-medium text-white opacity-0 shadow-xl backdrop-blur-xl transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100">
            Menú de árboles
          </span>
        </button>

        {/* 2. Agregar nodos e indicadores */}
        <button
          type="button"
          onClick={() => {
            if (panelOpen && rightMode === "options") {
              setPanelOpen(false);
            } else {
              setRightMode("options");
              setPanelOpen(true);
            }
          }}
          className={`group relative flex h-8 w-8 items-center justify-center rounded-xl transition ${
            panelOpen && rightMode === "options"
              ? "bg-gold/20 text-gold shadow-[0_0_16px_rgba(20,184,166,0.3)]"
              : "text-zinc-400 hover:bg-white/[0.08] hover:text-white"
          }`}
          aria-label="Agregar nodos e indicadores"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9}>
            <rect x="3" y="3" width="18" height="18" rx="4" />
            <path strokeLinecap="round" d="M12 8v8M8 12h8" />
          </svg>
          <span className="pointer-events-none absolute left-full top-1/2 ml-2.5 -translate-y-1/2 translate-x-1 whitespace-nowrap rounded-lg border border-white/12 bg-[#0d0f16]/95 px-2.5 py-1 text-[11px] font-medium text-white opacity-0 shadow-xl backdrop-blur-xl transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100">
            Agregar nodos
          </span>
        </button>

        <span className="my-0.5 h-px w-5 bg-white/10" />

        {/* 3. Activo y broker */}
        <button
          type="button"
          onClick={() => {
            if (panelOpen && rightMode === "edit" && editTab === "market") {
              setPanelOpen(false);
            } else {
              selectNodeAndTab({ kind: "market" });
              setRightMode("edit");
              setPanelOpen(true);
            }
          }}
          className={`group relative flex h-8 w-8 items-center justify-center rounded-xl transition ${
            panelOpen && rightMode === "edit" && editTab === "market"
              ? "bg-blue-500/20 text-blue-400 shadow-[0_0_16px_rgba(59,130,246,0.3)]"
              : "text-zinc-400 hover:bg-white/[0.08] hover:text-white"
          }`}
          aria-label="Activo y broker"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
            <path d="M7 4v3m0 8v5" />
            <rect x="5" y="7" width="4" height="8" rx="1" />
            <path d="M17 5v4m0 6v5" />
            <rect x="15" y="9" width="4" height="6" rx="1" />
          </svg>
          <span className="pointer-events-none absolute left-full top-1/2 ml-2.5 -translate-y-1/2 translate-x-1 whitespace-nowrap rounded-lg border border-white/12 bg-[#0d0f16]/95 px-2.5 py-1 text-[11px] font-medium text-white opacity-0 shadow-xl backdrop-blur-xl transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100">
            1. Activo y broker
          </span>
        </button>

        {/* 4. Entradas y reglas */}
        <button
          type="button"
          onClick={() => {
            if (panelOpen && rightMode === "edit" && editTab === "rules") {
              setPanelOpen(false);
            } else {
              setEditTab("rules");
              setRightMode("edit");
              setPanelOpen(true);
            }
          }}
          className={`group relative flex h-8 w-8 items-center justify-center rounded-xl transition ${
            panelOpen && rightMode === "edit" && editTab === "rules"
              ? "bg-emerald-500/20 text-emerald-400 shadow-[0_0_16px_rgba(16,185,129,0.3)]"
              : "text-zinc-400 hover:bg-white/[0.08] hover:text-white"
          }`}
          aria-label="Entradas y reglas"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
            <path strokeLinecap="round" d="M4 7h10M18 7h2M4 17h4M12 17h8" />
            <circle cx="16" cy="7" r="2" />
            <circle cx="10" cy="17" r="2" />
          </svg>
          <span className="pointer-events-none absolute left-full top-1/2 ml-2.5 -translate-y-1/2 translate-x-1 whitespace-nowrap rounded-lg border border-white/12 bg-[#0d0f16]/95 px-2.5 py-1 text-[11px] font-medium text-white opacity-0 shadow-xl backdrop-blur-xl transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100">
            2. Entradas y reglas
          </span>
        </button>

        {/* 5. Gestión de riesgo (SL / TP / Break Even / Candado) */}
        <button
          type="button"
          onClick={() => {
            if (panelOpen && rightMode === "edit" && editTab === "risk") {
              setPanelOpen(false);
            } else {
              selectNodeAndTab({ kind: "risk" });
              setRightMode("edit");
              setPanelOpen(true);
            }
          }}
          className={`group relative flex h-8 w-8 items-center justify-center rounded-xl transition ${
            panelOpen && rightMode === "edit" && editTab === "risk"
              ? "bg-amber-500/20 text-amber-400 shadow-[0_0_16px_rgba(245,158,11,0.3)]"
              : "text-zinc-400 hover:bg-white/[0.08] hover:text-white"
          }`}
          aria-label="Gestión de riesgo"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z" />
            <path d="M9.5 12.2l1.8 1.8 3.7-3.8" />
          </svg>
          <span className="pointer-events-none absolute left-full top-1/2 ml-2.5 -translate-y-1/2 translate-x-1 whitespace-nowrap rounded-lg border border-white/12 bg-[#0d0f16]/95 px-2.5 py-1 text-[11px] font-medium text-white opacity-0 shadow-xl backdrop-blur-xl transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100">
            3. Riesgo (SL / TP)
          </span>
        </button>

        {/* 6. Horario y cronómetro */}
        <button
          type="button"
          onClick={() => {
            if (panelOpen && rightMode === "edit" && editTab === "schedule") {
              setPanelOpen(false);
            } else {
              selectNodeAndTab({ kind: "schedule" });
              setRightMode("edit");
              setPanelOpen(true);
            }
          }}
          className={`group relative flex h-8 w-8 items-center justify-center rounded-xl transition ${
            panelOpen && rightMode === "edit" && editTab === "schedule"
              ? "bg-sky-500/20 text-sky-400 shadow-[0_0_16px_rgba(56,189,248,0.3)]"
              : "text-zinc-400 hover:bg-white/[0.08] hover:text-white"
          }`}
          aria-label="Horario y cronómetro"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="13" r="8" />
            <path d="M12 9v4l2.5 1.5M9 3h6M12 3v2" />
          </svg>
          {useSchedule && (
            <span
              className={`absolute right-1 top-1 h-1.5 w-1.5 rounded-full ${
                liveSchedule.inSession ? "bg-emerald-400 animate-pulse" : "bg-sky-400"
              }`}
            />
          )}
          <span className="pointer-events-none absolute left-full top-1/2 ml-2.5 -translate-y-1/2 translate-x-1 whitespace-nowrap rounded-lg border border-white/12 bg-[#0d0f16]/95 px-2.5 py-1 text-[11px] font-medium text-white opacity-0 shadow-xl backdrop-blur-xl transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100">
            4. Horario y cronómetro
          </span>
        </button>

        {/* 7. Mis árboles y bots */}
        <button
          type="button"
          onClick={() => {
            if (panelOpen && rightMode === "saved") {
              setPanelOpen(false);
            } else {
              setRightMode("saved");
              setPanelOpen(true);
            }
          }}
          className={`group relative flex h-8 w-8 items-center justify-center rounded-xl transition ${
            panelOpen && rightMode === "saved"
              ? "bg-indigo-500/20 text-indigo-400 shadow-[0_0_16px_rgba(129,140,248,0.3)]"
              : "text-zinc-400 hover:bg-white/[0.08] hover:text-white"
          }`}
          aria-label="Mis árboles y bots"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
            <circle cx="6" cy="6" r="2.5" />
            <circle cx="18" cy="18" r="2.5" />
            <circle cx="18" cy="6" r="2.5" />
            <path strokeLinecap="round" d="M6 8.5v7a2.5 2.5 0 002.5 2.5h7M6 8.5c0 2.5 2 3.5 5 3.5h4.5a2.5 2.5 0 002.5-2.5v-1" />
          </svg>
          {strategies.length > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-gold px-1 font-mono text-[8.5px] font-black text-black">
              {strategies.length}
            </span>
          )}
          <span className="pointer-events-none absolute left-full top-1/2 ml-2.5 -translate-y-1/2 translate-x-1 whitespace-nowrap rounded-lg border border-white/12 bg-[#0d0f16]/95 px-2.5 py-1 text-[11px] font-medium text-white opacity-0 shadow-xl backdrop-blur-xl transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100">
            Mis árboles ({strategies.length})
          </span>
        </button>

        <span className="my-0.5 h-px w-5 bg-white/10" />

        {/* 8. Ver operaciones en vivo (Monitor flotante) */}
        {currentStrategyRecord && (
          <button
            type="button"
            onClick={() => setLiveMonitorId(currentStrategyRecord.id)}
            className={`group relative flex h-8 w-8 items-center justify-center rounded-xl transition ${
              liveMonitorId === currentStrategyRecord.id
                ? "bg-emerald-500/25 text-emerald-300 shadow-[0_0_16px_rgba(16,185,129,0.4)]"
                : currentStrategyRecord.isActive
                  ? "text-emerald-400 hover:bg-emerald-500/15 hover:text-emerald-300"
                  : "text-zinc-400 hover:bg-white/[0.08] hover:text-white"
            }`}
            aria-label="Monitor de operaciones en vivo"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
              <polygon points="6 4 20 12 6 20 6 4" />
            </svg>
            {currentStrategyRecord.isActive && (
              <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            )}
            <span className="pointer-events-none absolute left-full top-1/2 ml-2.5 -translate-y-1/2 translate-x-1 whitespace-nowrap rounded-lg border border-white/12 bg-[#0d0f16]/95 px-2.5 py-1 text-[11px] font-medium text-white opacity-0 shadow-xl backdrop-blur-xl transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100">
              Operaciones en vivo
            </span>
          </button>
        )}

        {/* 9. Activar / Pausar Bot 24/7 (si ya está guardada) */}
        {currentStrategyRecord && (
          <button
            type="button"
            onClick={() => {
              const turningOn = !currentStrategyRecord.isActive;
              void onToggleStrategy(currentStrategyRecord).then(() => {
                if (turningOn) setLiveMonitorId(currentStrategyRecord.id);
              });
            }}
            className={`group relative flex h-8 w-8 items-center justify-center rounded-xl transition ${
              currentStrategyRecord.isActive
                ? "bg-emerald-500/20 text-emerald-400 shadow-[0_0_16px_rgba(16,185,129,0.35)] hover:bg-emerald-500/30"
                : "text-zinc-400 hover:bg-white/[0.08] hover:text-emerald-300"
            }`}
            aria-label={currentStrategyRecord.isActive ? "Pausar bot 24/7" : "Activar bot 24/7"}
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3v7" />
              <path d="M18.36 6.64a9 9 0 1 1-12.73 0" />
            </svg>
            {currentStrategyRecord.isActive && (
              <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            )}
            <span className="pointer-events-none absolute left-full top-1/2 ml-2.5 -translate-y-1/2 translate-x-1 whitespace-nowrap rounded-lg border border-white/12 bg-[#0d0f16]/95 px-2.5 py-1 text-[11px] font-medium text-white opacity-0 shadow-xl backdrop-blur-xl transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100">
              {currentStrategyRecord.isActive ? "Bot 24/7 activo (pausar)" : "Activar bot 24/7"}
            </span>
          </button>
        )}

        {/* 10. Backtest histórico */}
        <button
          type="button"
          disabled={backtesting || !hasExecutableNodes || subStrategies.length > 0}
          onClick={() => void onBacktest(compilePayload())}
          className={`group relative flex h-8 w-8 items-center justify-center rounded-xl transition disabled:opacity-30 ${
            backtesting
              ? "bg-purple-500/20 text-purple-300"
              : "text-zinc-400 hover:bg-purple-500/15 hover:text-purple-300"
          }`}
          aria-label="Ejecutar Backtest"
        >
          <svg
            className={`h-4 w-4 ${backtesting ? "animate-spin" : ""}`}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {backtesting ? (
              <path d="M21 12a9 9 0 1 1-6.22-8.56" />
            ) : (
              <path d="M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5m4 1v4l2.5 1.5" />
            )}
          </svg>
          <span className="pointer-events-none absolute left-full top-1/2 ml-2.5 -translate-y-1/2 translate-x-1 whitespace-nowrap rounded-lg border border-white/12 bg-[#0d0f16]/95 px-2.5 py-1 text-[11px] font-medium text-white opacity-0 shadow-xl backdrop-blur-xl transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100">
            {backtesting ? "Simulando historial..." : "Backtest histórico"}
          </span>
        </button>

        {/* 10. Ordenar y centrar nodos */}
        <button
          type="button"
          onClick={autoArrange}
          className="group relative flex h-8 w-8 items-center justify-center rounded-xl text-zinc-400 transition hover:bg-white/[0.08] hover:text-white"
          aria-label="Ordenar nodos"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
            <rect x="6" y="4" width="12" height="4" rx="1.2" />
            <rect x="6" y="10" width="12" height="4" rx="1.2" />
            <rect x="6" y="16" width="12" height="4" rx="1.2" />
          </svg>
          <span className="pointer-events-none absolute left-full top-1/2 ml-2.5 -translate-y-1/2 translate-x-1 whitespace-nowrap rounded-lg border border-white/12 bg-[#0d0f16]/95 px-2.5 py-1 text-[11px] font-medium text-white opacity-0 shadow-xl backdrop-blur-xl transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100">
            Ordenar nodos
          </span>
        </button>

        {/* 11. Mostrar / Ocultar panel */}
        <button
          type="button"
          onClick={() => setPanelOpen((v) => !v)}
          className="group relative flex h-8 w-8 items-center justify-center rounded-xl text-zinc-400 transition hover:bg-white/[0.08] hover:text-white"
          aria-label={panelOpen ? "Ocultar panel" : "Mostrar panel"}
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
            {panelOpen ? (
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 6l-6 6 6 6" />
            ) : (
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 6l6 6-6 6" />
            )}
          </svg>
          <span className="pointer-events-none absolute left-full top-1/2 ml-2.5 -translate-y-1/2 translate-x-1 whitespace-nowrap rounded-lg border border-white/12 bg-[#0d0f16]/95 px-2.5 py-1 text-[11px] font-medium text-white opacity-0 shadow-xl backdrop-blur-xl transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100">
            {panelOpen ? "Ocultar panel" : "Mostrar panel"}
          </span>
        </button>
      </nav>

      {/* FLOATING LEFT DRAWER (Docked cleanly beside the left icon rail) */}
      {panelOpen && (
        <aside className="absolute left-[68px] top-16 bottom-16 z-30 flex w-[360px] max-w-[calc(100vw-5.5rem)] flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#0a0b10]/95 shadow-[0_20px_60px_rgba(0,0,0,0.8)] backdrop-blur-xl">
          {/* Panel Header (Icons + Active Tool Label) */}
          <div className="flex items-center justify-between border-b border-white/[0.08] px-3.5 py-2.5 shrink-0">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setRightMode("options")}
                className={`flex h-7 w-7 items-center justify-center rounded-lg transition ${
                  rightMode === "options"
                    ? "bg-gold/18 text-gold"
                    : "text-zinc-500 hover:bg-white/[0.06] hover:text-white"
                }`}
                title="Agregar nodos"
                aria-label="Agregar nodos"
              >
                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                  <rect x="3" y="3" width="18" height="18" rx="4" />
                  <path strokeLinecap="round" d="M12 8v8M8 12h8" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => setRightMode("edit")}
                className={`flex h-7 w-7 items-center justify-center rounded-lg transition ${
                  rightMode === "edit"
                    ? "bg-gold/18 text-gold"
                    : "text-zinc-500 hover:bg-white/[0.06] hover:text-white"
                }`}
                title="Editar estrategia"
                aria-label="Editar estrategia"
              >
                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" d="M4 7h10M18 7h2M4 17h4M12 17h8" />
                  <circle cx="16" cy="7" r="2" />
                  <circle cx="10" cy="17" r="2" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => setRightMode("saved")}
                className={`flex h-7 w-7 items-center justify-center rounded-lg transition ${
                  rightMode === "saved"
                    ? "bg-gold/18 text-gold"
                    : "text-zinc-500 hover:bg-white/[0.06] hover:text-white"
                }`}
                title={`Mis árboles (${strategies.length})`}
                aria-label="Mis árboles"
              >
                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                  <circle cx="6" cy="6" r="2.5" />
                  <circle cx="18" cy="18" r="2.5" />
                  <circle cx="18" cy="6" r="2.5" />
                  <path strokeLinecap="round" d="M6 8.5v7a2.5 2.5 0 002.5 2.5h7M6 8.5c0 2.5 2 3.5 5 3.5h4.5a2.5 2.5 0 002.5-2.5v-1" />
                </svg>
              </button>
              <span className="ml-1.5 text-[11px] font-semibold text-zinc-300">
                {rightMode === "options"
                  ? "Agregar nodos"
                  : rightMode === "edit"
                    ? "Editar"
                    : `Mis árboles (${strategies.length})`}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setPanelOpen(false)}
              className="flex h-6 w-6 items-center justify-center rounded-md text-xs text-zinc-500 transition hover:bg-white/[0.06] hover:text-white"
              aria-label="Ocultar panel flotante"
            >
              ×
            </button>
          </div>

          {/* Panel Body */}
          <div className="min-h-0 flex-1 overflow-y-auto scrollbar-none p-4">
            {rightMode === "options" && (
              <div className="space-y-4">
                <p className="text-[11px] text-zinc-500">
                  Clic o arrastra indicadores o tus propias estrategias al árbol de pensamiento.
                </p>

                <div className="space-y-3">
                  {(
                    [
                      { id: "price_action", title: "Acción de Precio & HTF", tone: "text-amber-300" },
                      { id: "indicator", title: "Indicadores", tone: "text-emerald-400" },
                      { id: "schedule", title: "Cronómetro", tone: "text-sky-400" },
                    ] as const
                  ).map((grp) => {
                    const items = FIVE_FUNCTIONAL_NODES.filter((n) => n.group === grp.id);
                    if (items.length === 0) return null;
                    return (
                      <div key={grp.id} className="space-y-1">
                        <div className={`text-[9px] font-bold uppercase tracking-widest ${grp.tone}`}>
                          {grp.title}
                        </div>
                        <div className="divide-y divide-white/[0.06]">
                          {items.map((opt) => (
                            <div
                              key={opt.id}
                              draggable
                              onDragStart={(e) => {
                                e.dataTransfer.setData(DRAG_MIME, opt.id);
                                e.dataTransfer.effectAllowed = "copy";
                              }}
                              onClick={() => addFunctionalNode(opt)}
                              className="group flex cursor-grab items-center justify-between gap-2 py-2 transition hover:pl-1 active:cursor-grabbing"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`h-1.5 w-1.5 rounded-full ${
                                      opt.tone === "sky"
                                        ? "bg-sky-400"
                                        : opt.tone === "amber"
                                          ? "bg-amber-400"
                                          : "bg-emerald-400"
                                    }`}
                                  />
                                  <span className="text-xs font-semibold text-zinc-100 group-hover:text-gold transition">
                                    {opt.label}
                                  </span>
                                </div>
                                <div className="mt-0.5 pl-3.5 font-mono text-[10px] text-zinc-500">
                                  {opt.formula}
                                </div>
                              </div>
                              <span
                                className={`shrink-0 text-xs font-bold ${
                                  opt.tone === "sky"
                                    ? "text-sky-400"
                                    : opt.tone === "amber"
                                      ? "text-amber-400"
                                      : "text-emerald-400"
                                }`}
                              >
                                {opt.kind === "schedule" && useSchedule ? "Activo" : "+"}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Mis estrategias propias arrastrables al árbol de pensamiento */}
                <div className="border-t border-white/[0.08] pt-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-indigo-300">
                      Mis estrategias ({composableStrategies.length})
                    </span>
                    <span className="text-[10px] text-zinc-500">Arrastra o clic</span>
                  </div>

                  {composableStrategies.length === 0 ? (
                    <p className="text-[11px] text-zinc-500">
                      Guarda una estrategia para poder combinarla dentro de un nuevo árbol.
                    </p>
                  ) : (
                    <div className="divide-y divide-white/[0.06]">
                      {composableStrategies.map((st) => {
                        const cfg = (st.config || {}) as unknown as Record<string, unknown>;
                        const alreadyAdded = subStrategies.some((s) => s.strategyId === st.id);
                        const jcTag = cfg.jcPreset
                          ? getJcPresetClient(String(cfg.jcPreset))?.tag
                          : null;
                        return (
                          <div
                            key={`drag-sub-${st.id}`}
                            draggable
                            onDragStart={(e) => {
                              e.dataTransfer.setData(DRAG_SUB_MIME, String(st.id));
                              e.dataTransfer.effectAllowed = "copy";
                            }}
                            onClick={() => addSubStrategyToTree(st)}
                            className="group flex cursor-grab items-center justify-between gap-2 py-2 transition hover:pl-1 active:cursor-grabbing"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" />
                                {jcTag && (
                                  <span className="rounded bg-gold/15 px-1 py-0.5 font-mono text-[9px] font-bold text-gold">
                                    {jcTag}
                                  </span>
                                )}
                                <span className="truncate text-xs font-semibold text-zinc-100 group-hover:text-indigo-300 transition">
                                  {st.name}
                                </span>
                              </div>
                              <div className="mt-0.5 pl-3 font-mono text-[10px] text-zinc-500">
                                {formatMarketPair(String(cfg.symbol || "BTCUSDT"))} ·{" "}
                                {String(cfg.interval || "15m")}
                              </div>
                            </div>
                            <span className="shrink-0 text-[11px] font-bold text-indigo-300">
                              {alreadyAdded ? "En árbol" : "+"}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="border-t border-white/[0.08] pt-3 space-y-2">
                  <span className="block text-[10px] font-bold uppercase tracking-widest text-zinc-500">
                    Unión en el árbol
                  </span>
                  <div className="flex items-center gap-4 text-xs">
                    <button
                      type="button"
                      onClick={() => setLogic("AND")}
                      className={logic === "AND" ? "font-bold text-gold" : "text-zinc-500 hover:text-white"}
                    >
                      Y (Todas)
                    </button>
                    <button
                      type="button"
                      onClick={() => setLogic("OR")}
                      className={logic === "OR" ? "font-bold text-gold" : "text-zinc-500 hover:text-white"}
                    >
                      O (Cualquiera)
                    </button>
                  </div>
                </div>
              </div>
            )}

            {rightMode === "edit" && (
              <div className="space-y-4 pb-4">
                {/* Cabecera compacta + Pestañas limpias (sin scroll eterno) */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.025] px-3 py-2">
                    <div className="min-w-0">
                      <div className="text-[9px] font-bold uppercase tracking-wider text-gold">
                        {editingId ? `Estrategia #${editingId}` : "Nueva estrategia"}
                      </div>
                      <div className="truncate text-xs font-semibold text-white">
                        {name || "Sin nombre"}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRightMode("saved")}
                      className="shrink-0 rounded-lg border border-white/12 px-2 py-1 text-[10px] font-semibold text-zinc-300 transition hover:border-white/25 hover:text-white"
                    >
                      Mis árboles
                    </button>
                  </div>

                  {/* Resumen simple en español humano */}
                  <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-[11px] leading-relaxed text-zinc-300">
                    Opera <strong className="font-semibold text-white">{formatMarketPair(symbol)}</strong> en velas de{" "}
                    <strong className="font-semibold text-white">{interval}</strong> por{" "}
                    <strong className="font-semibold text-white">
                      {broker === "mt5" ? "MetaTrader 5" : broker.toUpperCase()}
                    </strong>{" "}
                    ·{" "}
                    {direction === "long"
                      ? "solo compras"
                      : direction === "short"
                        ? "solo ventas"
                        : "compras y ventas"}
                    .
                  </div>

                  {/* 4 Pasos del Editor (español claro) */}
                  <div className="grid grid-cols-4 gap-1 rounded-xl border border-white/[0.08] bg-black/50 p-1">
                    {(
                      [
                        { id: "market", label: "1. Activo" },
                        {
                          id: "rules",
                          label: `2. Entradas${rules.length + subStrategies.length > 0 ? ` (${rules.length + subStrategies.length})` : ""}`,
                        },
                        { id: "risk", label: "3. Riesgo" },
                        { id: "schedule", label: "4. Horario" },
                      ] as const
                    ).map((tab) => {
                      const active = editTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setEditTab(tab.id)}
                          className={`relative rounded-lg py-1.5 text-[10px] font-semibold transition ${
                            active
                              ? "bg-gold/18 text-gold shadow-[inset_0_0_0_1px_rgba(20,184,166,0.35)]"
                              : "text-zinc-400 hover:bg-white/[0.05] hover:text-white"
                          }`}
                        >
                          <span>{tab.label}</span>
                          {tab.id === "schedule" && useSchedule && (
                            <span
                              className={`ml-1 inline-block h-1.5 w-1.5 rounded-full align-middle ${
                                liveSchedule.inSession ? "bg-emerald-400" : "bg-sky-400"
                              }`}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* PASO 1: QUÉ ACTIVO OPERA Y CON QUÉ CUENTA */}
                {editTab === "market" && (
                  <section className="space-y-3.5 rounded-xl border border-white/[0.08] bg-white/[0.015] p-3.5">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-widest text-gold">
                        1. Qué opera esta estrategia
                      </span>
                      <p className="mt-0.5 text-[11px] text-zinc-500">
                        Elige el activo, la plataforma y si abre compras, ventas o ambas.
                      </p>
                    </div>

                    <div>
                      <label className="block text-[10px] uppercase tracking-wider text-zinc-500">
                        Nombre de tu estrategia
                      </label>
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Ej. Mi estrategia de Oro"
                        className={flatInput}
                      />
                    </div>

                    <div>
                      <span className="block text-[10px] uppercase tracking-wider text-zinc-500">
                        ¿Qué operaciones puede abrir?
                      </span>
                      <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                        {(
                          [
                            { id: "both", label: "Ambas", tone: "border-gold/50 bg-gold/15 text-gold" },
                            { id: "long", label: "Compras", tone: "border-emerald-400/50 bg-emerald-500/15 text-emerald-300" },
                            { id: "short", label: "Ventas", tone: "border-amber-400/50 bg-amber-500/15 text-amber-300" },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setDirection(opt.id)}
                            className={`rounded-lg border py-1.5 text-[11px] font-semibold transition ${
                              direction === opt.id
                                ? opt.tone
                                : "border-white/10 bg-white/[0.02] text-zinc-400 hover:text-white"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="block text-[10px] uppercase tracking-wider text-zinc-500">
                        Plataforma donde opera
                      </span>
                      <div className="mt-1.5 flex items-center gap-4 border-b border-white/15">
                        {BROKERS.map((b) => (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => handleBrokerChange(b.id)}
                            className={`relative pb-1.5 text-xs font-semibold transition ${
                              broker === b.id ? "text-gold" : "text-zinc-500 hover:text-white"
                            }`}
                          >
                            {b.label}
                            {broker === b.id && <span className="absolute inset-x-0 bottom-0 h-[2px] bg-gold" />}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3">
                      <div>
                        <label className="block text-[10px] uppercase tracking-wider text-zinc-500">
                          Activo (Moneda / Oro / Índice)
                        </label>
                        <select value={symbol} onChange={(e) => setSymbol(e.target.value)} className={flatSelect}>
                          {strategyMarkets.map((m) => (
                            <option key={m.symbol} value={m.symbol} className="bg-[#0b0b0f]">
                              {formatMarketPair(m.symbol)} — {m.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] uppercase tracking-wider text-zinc-500">
                            Velas del gráfico
                          </span>
                          <span className="text-[10px] text-zinc-500">
                            {interval === "1m"
                              ? "Cada 1 min"
                              : interval === "5m"
                                ? "Cada 5 min"
                                : interval === "15m"
                                  ? "Cada 15 min"
                                  : interval === "30m"
                                    ? "Cada 30 min"
                                    : interval === "1h"
                                      ? "Cada 1 hora"
                                      : interval === "4h"
                                        ? "Cada 4 horas"
                                        : "Velas diarias"}
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2.5 border-b border-white/15">
                          {INTERVALS.map((tf) => (
                            <button
                              key={tf}
                              type="button"
                              onClick={() => setInterval(tf)}
                              className={`relative pb-1.5 font-mono text-xs font-semibold transition ${
                                interval === tf ? "text-gold" : "text-zinc-500 hover:text-white"
                              }`}
                            >
                              {tf}
                              {interval === tf && (
                                <span className="absolute inset-x-0 bottom-0 h-[2px] bg-gold" />
                              )}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Estado REAL de conexión del broker */}
                      <div>
                        <label className="block text-[10px] uppercase tracking-wider text-zinc-500">
                          Tu cuenta de {broker === "mt5" ? "MetaTrader 5" : broker.toUpperCase()}
                        </label>
                        {brokerAccounts.length === 0 ? (
                          <div className="mt-1.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-2.5 space-y-2">
                            <div className="flex items-center gap-2 text-[11px] font-semibold text-amber-300">
                              <span className="h-2 w-2 rounded-full bg-amber-400" />
                              <span>
                                Aún no has conectado {broker === "mt5" ? "MetaTrader 5" : broker.toUpperCase()}
                              </span>
                            </div>
                            <p className="text-[10px] leading-relaxed text-zinc-400">
                              Puedes guardar y probar esta estrategia, pero para abrir operaciones reales/demo debes enlazar tu cuenta primero.
                            </p>
                            <Link
                              href="/cuentas"
                              className="inline-flex w-full items-center justify-center rounded-lg bg-amber-400/20 border border-amber-400/40 py-1.5 text-[11px] font-bold text-amber-200 transition hover:bg-amber-400/30"
                            >
                              Ir a Conexiones para enlazar ahora →
                            </Link>
                          </div>
                        ) : (
                          <select
                            value={brokerAccountId}
                            onChange={(e) => setBrokerAccountId(e.target.value)}
                            className={flatSelect}
                          >
                            <option value="" className="bg-[#0b0b0f]">
                              Cuenta principal ({brokerAccounts[0]?.accountName})
                            </option>
                            {brokerAccounts.map((a) => (
                              <option key={a.id} value={a.id} className="bg-[#0b0b0f]">
                                {a.accountName}
                                {a.externalRef ? ` (#${a.externalRef})` : ""}
                                {a.isPrimary ? " · Principal" : ""}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>

                      <div>
                        <label className="block text-[10px] uppercase tracking-wider text-zinc-500">
                          Notas personales (opcional)
                        </label>
                        <textarea
                          rows={2}
                          value={description}
                          onChange={(e) => setDescription(e.target.value)}
                          placeholder="Escribe aquí un recordatorio para ti..."
                          className="mt-1 w-full resize-none rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 text-[11px] text-zinc-200 placeholder:text-zinc-600 outline-none focus:border-gold"
                        />
                      </div>
                    </div>
                  </section>
                )}

                {/* PASO 2: CUÁNDO ENTRA Y CÓMO FUNCIONA */}
                {editTab === "rules" && (
                  <div className="space-y-3.5">
                    {activeJcPreset && (
                      <section className="space-y-2 rounded-xl border border-emerald-400/30 bg-emerald-500/[0.04] p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-400">
                            Cómo funciona esta estrategia
                          </span>
                          <span className="rounded bg-gold/15 px-1.5 py-0.5 font-mono text-[9px] font-bold text-gold">
                            {activeJcPreset.tag}
                          </span>
                        </div>
                        <p className="text-[11px] leading-relaxed text-zinc-200">
                          {activeJcPreset.id === "doble_engano"
                            ? "Busca velas de engaño con mecha larga en Oro (5 min), espera retroceso y confirmación contra la dirección de la hora (H1), entra con Stop Loss automático y protege ganancias subiendo el candado paso a paso (+50 → BE, +100 → +50, +150 → +100)."
                            : activeJcPreset.description}
                        </p>
                        <div className="font-mono text-[10px] text-zinc-400">
                          Horario base: {activeJcPreset.scheduleLabel}
                        </div>
                      </section>
                    )}
                    {subStrategies.length > 0 && (
                      <section className="space-y-3 rounded-xl border border-indigo-400/30 bg-indigo-500/[0.04] p-3.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold uppercase tracking-widest text-indigo-300">
                            Estrategias en árbol ({subStrategies.length})
                          </span>
                          <button
                            type="button"
                            onClick={() => setRightMode("options")}
                            className="text-[10px] font-semibold text-indigo-300 hover:underline"
                          >
                            + Agregar
                          </button>
                        </div>

                        <div className="space-y-2">
                          {subStrategies.map((subRef) => {
                            const subItem = strategies.find((s) => s.id === subRef.strategyId);
                            return (
                              <div
                                key={`edit-sub-${subRef.strategyId}`}
                                className="rounded-xl border border-white/[0.07] bg-black/35 p-2.5 space-y-2"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="truncate text-xs font-semibold text-white">
                                    {subItem?.name || subRef.name || `Estrategia #${subRef.strategyId}`}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => removeSubStrategy(subRef.strategyId)}
                                    className="text-[10px] text-red-400/80 hover:text-red-400"
                                  >
                                    Quitar
                                  </button>
                                </div>

                                <div className="grid grid-cols-3 gap-1">
                                  {(
                                    [
                                      { id: "entry", label: "Entrada" },
                                      { id: "confirm", label: "Confirmar" },
                                      { id: "exit", label: "Salida" },
                                    ] as const
                                  ).map((r) => (
                                    <button
                                      key={r.id}
                                      type="button"
                                      onClick={() => updateSubStrategyRole(subRef.strategyId, r.id)}
                                      className={`rounded-md border py-1 text-[10px] font-semibold transition ${
                                        (subRef.role || "entry") === r.id
                                          ? "border-indigo-400/60 bg-indigo-500/20 text-indigo-200"
                                          : "border-white/10 bg-white/[0.02] text-zinc-400 hover:text-white"
                                      }`}
                                    >
                                      {r.label}
                                    </button>
                                  ))}
                                </div>

                                {subItem && (
                                  <button
                                    type="button"
                                    onClick={() => loadStrategyToCanvas(subItem)}
                                    className="w-full rounded-lg border border-white/10 bg-white/[0.04] py-1 text-[10px] font-semibold text-zinc-200 transition hover:border-gold/40 hover:text-gold"
                                  >
                                    Abrir estrategia original
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    )}

                    <section className="space-y-3 rounded-xl border border-white/[0.08] bg-white/[0.015] p-3.5">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-400">
                            Reglas ({rules.length})
                          </span>
                          <span className="text-[9px] text-zinc-500">Clic para agregar</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1">
                          {FIVE_FUNCTIONAL_NODES.filter((n) => n.kind === "rule").map((n) => (
                            <button
                              key={`quick-${n.id}`}
                              type="button"
                              onClick={() => addFunctionalNode(n)}
                              className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold transition ${
                                n.group === "price_action"
                                  ? "border-amber-500/25 bg-amber-500/[0.06] text-amber-200 hover:border-amber-400/60"
                                  : "border-white/10 bg-white/[0.04] text-zinc-300 hover:border-emerald-400/50 hover:text-emerald-300"
                              }`}
                              title={`Agregar ${n.label}`}
                            >
                              +{n.shortBtn || n.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {rules.length === 0 ? (
                        <p className="text-[11px] text-zinc-500">
                          Sin reglas extra de indicadores. Usa los botones + arriba para crear condiciones de BUY, SELL o Salida.
                        </p>
                      ) : (
                        <div className="space-y-2.5">
                          {rules.map((rule) => {
                            const isFocused = selectedNode.kind === "rule" && selectedNode.id === rule.id;
                            return (
                              <div
                                key={`edit-rule-${rule.id}`}
                                onClick={() => setSelectedNode({ kind: "rule", id: rule.id })}
                                className={`space-y-2.5 rounded-xl border p-3 transition ${
                                  isFocused
                                    ? rule.zone === "entry"
                                      ? "border-emerald-400/50 bg-emerald-500/[0.06]"
                                      : rule.zone === "entry_short"
                                        ? "border-amber-400/50 bg-amber-500/[0.06]"
                                        : "border-red-400/50 bg-red-500/[0.06]"
                                    : "border-white/[0.07] bg-black/35"
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => updateRule(rule.id, { zone: "entry" })}
                                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                                        rule.zone === "entry"
                                          ? "bg-emerald-500/20 text-emerald-300"
                                          : "text-zinc-500 hover:text-white"
                                      }`}
                                    >
                                      BUY
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => updateRule(rule.id, { zone: "entry_short" })}
                                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                                        rule.zone === "entry_short"
                                          ? "bg-amber-500/20 text-amber-300"
                                          : "text-zinc-500 hover:text-white"
                                      }`}
                                    >
                                      SELL
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => updateRule(rule.id, { zone: "exit" })}
                                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                                        rule.zone === "exit"
                                          ? "bg-red-500/20 text-red-300"
                                          : "text-zinc-500 hover:text-white"
                                      }`}
                                    >
                                      Salida
                                    </button>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      removeRule(rule.id);
                                    }}
                                    className="text-[10px] font-semibold text-red-400/80 hover:text-red-400"
                                  >
                                    Quitar
                                  </button>
                                </div>

                                <div className="grid grid-cols-2 gap-2">
                                  <div>
                                    <label className="block text-[9px] uppercase text-zinc-500">Indicador</label>
                                    <select
                                      value={rule.indicator}
                                      onChange={(e) =>
                                        updateRule(rule.id, {
                                          indicator: e.target.value as RuleBlock["indicator"],
                                        })
                                      }
                                      className={flatSelect}
                                    >
                                      {INDICATOR_OPTIONS.map((opt) => (
                                        <option key={opt.id} value={opt.id} className="bg-[#0b0b0f]">
                                          {opt.label}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                  <div>
                                    <label className="block text-[9px] uppercase text-zinc-500">Operador</label>
                                    <select
                                      value={rule.operator}
                                      onChange={(e) =>
                                        updateRule(rule.id, { operator: e.target.value as BlockOperator })
                                      }
                                      className={flatSelect}
                                    >
                                      {OPERATOR_OPTIONS.map((op) => (
                                        <option key={op.id} value={op.id} className="bg-[#0b0b0f]">
                                          {op.label}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                </div>

                                <div className="space-y-1">
                                  <div className="flex items-center justify-between">
                                    <span className="text-[9px] uppercase text-zinc-500">Comparar con</span>
                                    <div className="flex items-center gap-2 text-[10px]">
                                      <button
                                        type="button"
                                        onClick={() => updateRule(rule.id, { targetType: "number" })}
                                        className={rule.targetType === "number" ? "font-bold text-gold" : "text-zinc-500"}
                                      >
                                        Número
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => updateRule(rule.id, { targetType: "indicator" })}
                                        className={rule.targetType === "indicator" ? "font-bold text-gold" : "text-zinc-500"}
                                      >
                                        Indicador
                                      </button>
                                    </div>
                                  </div>

                                  {rule.targetType === "number" ? (
                                    <input
                                      type="number"
                                      step="any"
                                      value={rule.numberValue}
                                      onChange={(e) => updateRule(rule.id, { numberValue: e.target.value })}
                                      className={`${flatInput} font-mono`}
                                    />
                                  ) : (
                                    <select
                                      value={rule.compareIndicator}
                                      onChange={(e) =>
                                        updateRule(rule.id, {
                                          compareIndicator: e.target.value as RuleBlock["compareIndicator"],
                                        })
                                      }
                                      className={flatSelect}
                                    >
                                      {COMPARE_OPTIONS.map((opt) => (
                                        <option key={opt.id} value={opt.id} className="bg-[#0b0b0f]">
                                          {opt.label}
                                        </option>
                                      ))}
                                    </select>
                                  )}
                                </div>

                                {rule.indicator === "rsi" && (
                                  <div>
                                    <label className="block text-[9px] uppercase text-zinc-500">Periodo RSI</label>
                                    <input
                                      type="number"
                                      min="2"
                                      value={params.rsiPeriod}
                                      onChange={(e) => setParams((p) => ({ ...p, rsiPeriod: e.target.value }))}
                                      className={`${flatInput} font-mono`}
                                    />
                                  </div>
                                )}

                                {(rule.indicator === "emaFast" ||
                                  rule.indicator === "emaSlow" ||
                                  (rule.targetType === "indicator" &&
                                    (rule.compareIndicator === "emaFast" ||
                                      rule.compareIndicator === "emaSlow"))) && (
                                  <div className="grid grid-cols-2 gap-2">
                                    <div>
                                      <label className="block text-[9px] uppercase text-zinc-500">EMA Rápida</label>
                                      <input
                                        type="number"
                                        min="2"
                                        value={params.emaFast}
                                        onChange={(e) => setParams((p) => ({ ...p, emaFast: e.target.value }))}
                                        className={`${flatInput} font-mono`}
                                      />
                                    </div>
                                    <div>
                                      <label className="block text-[9px] uppercase text-zinc-500">EMA Lenta</label>
                                      <input
                                        type="number"
                                        min="2"
                                        value={params.emaSlow}
                                        onChange={(e) => setParams((p) => ({ ...p, emaSlow: e.target.value }))}
                                        className={`${flatInput} font-mono`}
                                      />
                                    </div>
                                  </div>
                                )}

                                {(rule.indicator.startsWith("macd") ||
                                  (rule.targetType === "indicator" &&
                                    rule.compareIndicator.startsWith("macd"))) && (
                                  <div className="grid grid-cols-3 gap-2">
                                    <div>
                                      <label className="block text-[9px] text-zinc-500">Fast</label>
                                      <input
                                        type="number"
                                        value={params.macdFast}
                                        onChange={(e) => setParams((p) => ({ ...p, macdFast: e.target.value }))}
                                        className={`${flatInput} font-mono`}
                                      />
                                    </div>
                                    <div>
                                      <label className="block text-[9px] text-zinc-500">Slow</label>
                                      <input
                                        type="number"
                                        value={params.macdSlow}
                                        onChange={(e) => setParams((p) => ({ ...p, macdSlow: e.target.value }))}
                                        className={`${flatInput} font-mono`}
                                      />
                                    </div>
                                    <div>
                                      <label className="block text-[9px] text-zinc-500">Sig</label>
                                      <input
                                        type="number"
                                        value={params.macdSignal}
                                        onChange={(e) => setParams((p) => ({ ...p, macdSignal: e.target.value }))}
                                        className={`${flatInput} font-mono`}
                                      />
                                    </div>
                                  </div>
                                )}

                                {(rule.indicator.startsWith("bollinger") ||
                                  (rule.targetType === "indicator" &&
                                    rule.compareIndicator.startsWith("bollinger"))) && (
                                  <div className="grid grid-cols-2 gap-2">
                                    <div>
                                      <label className="block text-[9px] text-zinc-500">Periodo BB</label>
                                      <input
                                        type="number"
                                        value={params.bbPeriod}
                                        onChange={(e) => setParams((p) => ({ ...p, bbPeriod: e.target.value }))}
                                        className={`${flatInput} font-mono`}
                                      />
                                    </div>
                                    <div>
                                      <label className="block text-[9px] text-zinc-500">Desviación</label>
                                      <input
                                        type="number"
                                        step="any"
                                        value={params.bbStdDev}
                                        onChange={(e) => setParams((p) => ({ ...p, bbStdDev: e.target.value }))}
                                        className={`${flatInput} font-mono`}
                                      />
                                    </div>
                                  </div>
                                )}

                                {(rule.indicator === "highest_high" ||
                                  rule.indicator === "lowest_low" ||
                                  rule.indicator === "sweep" ||
                                  (rule.targetType === "indicator" &&
                                    (rule.compareIndicator === "highest_high" ||
                                      rule.compareIndicator === "lowest_low"))) && (
                                  <div>
                                    <label className="block text-[9px] uppercase text-zinc-500">
                                      Velas de estructura (N)
                                    </label>
                                    <input
                                      type="number"
                                      min="2"
                                      max="200"
                                      value={params.structurePeriod}
                                      onChange={(e) =>
                                        setParams((p) => ({ ...p, structurePeriod: e.target.value }))
                                      }
                                      className={`${flatInput} font-mono`}
                                    />
                                  </div>
                                )}

                                {rule.indicator === "htf_bias" && (
                                  <div>
                                    <label className="block text-[9px] uppercase text-zinc-500">
                                      Temporalidad mayor (HTF)
                                    </label>
                                    <div className="mt-1 flex items-center gap-1.5">
                                      {HTF_OPTIONS.map((tf) => (
                                        <button
                                          key={`htf-${tf}`}
                                          type="button"
                                          onClick={() => setParams((p) => ({ ...p, htfInterval: tf }))}
                                          className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold transition ${
                                            params.htfInterval === tf
                                              ? "border-amber-400/60 bg-amber-500/20 text-amber-200"
                                              : "border-white/10 bg-white/[0.03] text-zinc-400 hover:text-white"
                                          }`}
                                        >
                                          {tf}
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                {(rule.indicator === "atr" ||
                                  (rule.targetType === "indicator" && rule.compareIndicator === "atr")) && (
                                  <div>
                                    <label className="block text-[9px] uppercase text-zinc-500">Periodo ATR</label>
                                    <input
                                      type="number"
                                      min="2"
                                      max="100"
                                      value={params.atrPeriod}
                                      onChange={(e) => setParams((p) => ({ ...p, atrPeriod: e.target.value }))}
                                      className={`${flatInput} font-mono`}
                                    />
                                  </div>
                                )}

                                {rule.indicator === "volume_ratio" && (
                                  <div>
                                    <label className="block text-[9px] uppercase text-zinc-500">
                                      Promedio volumen (velas)
                                    </label>
                                    <input
                                      type="number"
                                      min="2"
                                      max="100"
                                      value={params.volumePeriod}
                                      onChange={(e) => setParams((p) => ({ ...p, volumePeriod: e.target.value }))}
                                      className={`${flatInput} font-mono`}
                                    />
                                  </div>
                                )}

                                {(rule.indicator === "candle_dir" ||
                                  rule.indicator === "engulfing" ||
                                  rule.indicator === "sweep" ||
                                  rule.indicator === "htf_bias") && (
                                  <div className="rounded-md bg-white/[0.03] px-2 py-1 text-[9px] text-zinc-400">
                                    Valores: <span className="font-mono text-emerald-300">1</span> = Alcista / BUY ·{" "}
                                    <span className="font-mono text-amber-300">-1</span> = Bajista / SELL ·{" "}
                                    <span className="font-mono text-zinc-300">0</span> = Neutro
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      <div className="flex items-center justify-between border-t border-white/[0.06] pt-2.5">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                          Unión de reglas
                        </span>
                        <div className="flex items-center gap-3 text-xs">
                          <button
                            type="button"
                            onClick={() => setLogic("AND")}
                            className={logic === "AND" ? "font-bold text-gold" : "text-zinc-500 hover:text-white"}
                          >
                            Y (Todas)
                          </button>
                          <button
                            type="button"
                            onClick={() => setLogic("OR")}
                            className={logic === "OR" ? "font-bold text-gold" : "text-zinc-500 hover:text-white"}
                          >
                            O (Cualquiera)
                          </button>
                        </div>
                      </div>
                    </section>
                  </div>
                )}

                {/* PASO 3: CUÁNTO ARRIESGA (SIN CAMPOS DUPLICADOS + AJUSTES AVANZADOS OPCIONALES) */}
                {editTab === "risk" && (
                  <div className="space-y-3.5">
                    {activeJcPreset ? (
                      <section className="space-y-3.5 rounded-xl border border-emerald-400/35 bg-emerald-500/[0.04] p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-400">
                              3. Cuánto arriesga · {activeJcPreset.shortName}
                            </span>
                            <p className="mt-0.5 text-[10px] text-zinc-400">
                              {activeJcPreset.exitSummary}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setJcPresetId(null);
                              setJcParams({});
                              selectNodeAndTab({ kind: "market" });
                            }}
                            className="shrink-0 text-[10px] font-semibold text-red-400/80 hover:text-red-400"
                          >
                            Quitar
                          </button>
                        </div>

                        {/* Lo esencial: 3 campos claros sin duplicar */}
                        <div className="grid grid-cols-3 gap-2.5">
                          <div>
                            <label className="block text-[9px] uppercase text-zinc-400">
                              {broker === "mt5" ? "Lotes" : "Cantidad"}
                            </label>
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={quantity}
                              onChange={(e) => setQuantity(e.target.value)}
                              className={`${flatInput} font-mono`}
                            />
                          </div>
                          <div>
                            <label className="block text-[9px] uppercase text-zinc-400">
                              Stop Loss (pips)
                            </label>
                            <input
                              type="number"
                              step="any"
                              min="5"
                              max="150"
                              value={jcParams.slPips ?? activeJcPreset.defaultParams.slPips}
                              onChange={(e) =>
                                setJcParams((prev) => ({ ...prev, slPips: Number(e.target.value) || 30 }))
                              }
                              className={`${flatInput} font-mono focus:border-red-500`}
                            />
                          </div>
                          <div>
                            <label className="block text-[9px] uppercase text-zinc-400">
                              Meta (0=Candado)
                            </label>
                            <input
                              type="number"
                              min="0"
                              value={jcParams.tpMinPips ?? activeJcPreset.defaultParams.tpMinPips}
                              onChange={(e) =>
                                setJcParams((prev) => ({
                                  ...prev,
                                  tpMinPips: Math.max(0, Number(e.target.value) || 0),
                                }))
                              }
                              className={`${flatInput} font-mono focus:border-emerald-500`}
                            />
                          </div>
                        </div>

                        <p className="rounded-lg bg-black/35 px-2.5 py-1.5 text-[10px] leading-relaxed text-zinc-400">
                          Con <strong className="text-zinc-200">Meta = 0</strong>, la estrategia no cierra temprano: deja correr la ganancia y sube el Stop Loss automáticamente con el candado.
                        </p>

                        {/* Desplegable de ajustes avanzados */}
                        <button
                          type="button"
                          onClick={() => setShowAdvancedMotor((v) => !v)}
                          className="flex w-full items-center justify-between rounded-lg border border-white/10 bg-black/30 px-2.5 py-1.5 text-[10px] font-semibold text-zinc-300 transition hover:border-white/25 hover:text-white"
                        >
                          <span>Ajustes avanzados del motor</span>
                          <span>{showAdvancedMotor ? "▲" : "▼"}</span>
                        </button>

                        {showAdvancedMotor && (
                          <div className="space-y-3 border-t border-white/[0.06] pt-2.5">
                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <label className="block text-[9px] uppercase text-zinc-500">SL mínimo (pips)</label>
                                <input
                                  type="number"
                                  step="any"
                                  min="1"
                                  value={jcParams.slMinPips ?? activeJcPreset.defaultParams.slMinPips}
                                  onChange={(e) =>
                                    setJcParams((prev) => ({ ...prev, slMinPips: Number(e.target.value) || 10 }))
                                  }
                                  className={`${flatInput} font-mono`}
                                />
                              </div>
                              <div>
                                <label className="block text-[9px] uppercase text-zinc-500">Margen entrada (±p)</label>
                                <input
                                  type="number"
                                  step="any"
                                  min="1"
                                  value={jcParams.entryBandPips ?? activeJcPreset.defaultParams.entryBandPips}
                                  onChange={(e) =>
                                    setJcParams((prev) => ({ ...prev, entryBandPips: Number(e.target.value) || 4 }))
                                  }
                                  className={`${flatInput} font-mono`}
                                />
                              </div>
                              <div>
                                <label className="block text-[9px] uppercase text-zinc-500">Máx. trades/día</label>
                                <input
                                  type="number"
                                  min="0"
                                  max="20"
                                  value={jcParams.dailyQuota ?? activeJcPreset.defaultParams.dailyQuota}
                                  onChange={(e) =>
                                    setJcParams((prev) => ({
                                      ...prev,
                                      dailyQuota: Math.max(0, Number(e.target.value) || 0),
                                    }))
                                  }
                                  className={`${flatInput} font-mono`}
                                />
                              </div>
                              <div>
                                <label className="block text-[9px] uppercase text-zinc-500">Máx. SL seguidos</label>
                                <input
                                  type="number"
                                  min="0"
                                  max="10"
                                  value={jcParams.maxConsecutiveLosses ?? activeJcPreset.defaultParams.maxConsecutiveLosses}
                                  onChange={(e) =>
                                    setJcParams((prev) => ({
                                      ...prev,
                                      maxConsecutiveLosses: Math.max(0, Number(e.target.value) || 0),
                                    }))
                                  }
                                  className={`${flatInput} font-mono`}
                                />
                              </div>
                              <div>
                                <label className="block text-[9px] uppercase text-zinc-500">Pausa tras SL (min)</label>
                                <input
                                  type="number"
                                  min="0"
                                  value={jcParams.cooldownAfterSlMin ?? activeJcPreset.defaultParams.cooldownAfterSlMin}
                                  onChange={(e) =>
                                    setJcParams((prev) => ({
                                      ...prev,
                                      cooldownAfterSlMin: Math.max(0, Number(e.target.value) || 0),
                                    }))
                                  }
                                  className={`${flatInput} font-mono`}
                                />
                              </div>
                              <div>
                                <label className="block text-[9px] uppercase text-zinc-500">Valor de 1 pip</label>
                                <input
                                  type="number"
                                  step="any"
                                  min="0.0001"
                                  value={jcParams.pipSize ?? activeJcPreset.defaultParams.pipSize}
                                  onChange={(e) =>
                                    setJcParams((prev) => ({ ...prev, pipSize: Number(e.target.value) || 1 }))
                                  }
                                  className={`${flatInput} font-mono`}
                                />
                              </div>
                            </div>

                            {activeJcPreset.category === "sinteticos" && (
                              <div className="grid grid-cols-2 gap-3 pt-1">
                                <div>
                                  <label className="block text-[9px] uppercase text-zinc-500">Dirección</label>
                                  <select
                                    value={jcParams.syntheticDirection || "auto"}
                                    onChange={(e) =>
                                      setJcParams((prev) => ({
                                        ...prev,
                                        syntheticDirection: e.target.value as "auto" | "buy" | "sell",
                                      }))
                                    }
                                    className={flatSelect}
                                  >
                                    <option value="auto" className="bg-[#0b0b0f]">Auto (Boom / Crash)</option>
                                    <option value="buy" className="bg-[#0b0b0f]">Solo Compras</option>
                                    <option value="sell" className="bg-[#0b0b0f]">Solo Ventas</option>
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-[9px] uppercase text-zinc-500">Spike mín (× vela)</label>
                                  <input
                                    type="number"
                                    step="0.5"
                                    min="2"
                                    value={jcParams.spikeMultiplier ?? 4}
                                    onChange={(e) =>
                                      setJcParams((prev) => ({ ...prev, spikeMultiplier: Number(e.target.value) || 4 }))
                                    }
                                    className={`${flatInput} font-mono`}
                                  />
                                </div>
                              </div>
                            )}

                            <div className="space-y-2 border-t border-white/[0.06] pt-2 text-[11px] text-zinc-300">
                              {activeJcPreset.id === "doble_engano" && (
                                <label className="flex items-center justify-between gap-2">
                                  <span>Respetar filtro de vela H1</span>
                                  <input
                                    type="checkbox"
                                    checked={jcParams.h1Filter ?? true}
                                    onChange={(e) => setJcParams((prev) => ({ ...prev, h1Filter: e.target.checked }))}
                                    className="accent-teal-400"
                                  />
                                </label>
                              )}
                              {activeJcPreset.id === "las_09" && (
                                <label className="flex items-center justify-between gap-2">
                                  <span>Doble lote en confluencia</span>
                                  <input
                                    type="checkbox"
                                    checked={jcParams.doubleSizeOnConfluence ?? true}
                                    onChange={(e) =>
                                      setJcParams((prev) => ({ ...prev, doubleSizeOnConfluence: e.target.checked }))
                                    }
                                    className="accent-teal-400"
                                  />
                                </label>
                              )}
                              <label className="flex items-center justify-between gap-2">
                                <span>Operar fuera de horario (solo pruebas)</span>
                                <input
                                  type="checkbox"
                                  checked={Boolean(jcParams.ignoreSchedule)}
                                  onChange={(e) => setJcParams((prev) => ({ ...prev, ignoreSchedule: e.target.checked }))}
                                  className="accent-teal-400"
                                />
                              </label>
                            </div>
                          </div>
                        )}
                      </section>
                    ) : (
                    <section className="space-y-3 rounded-xl border border-white/[0.08] bg-white/[0.015] p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-widest text-gold">
                          Tamaño y Protección
                        </span>
                        {!activeJcPreset && (
                          <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-black/40 p-0.5">
                            {(
                              [
                                { id: "pips", label: "Pips" },
                                { id: "rr", label: "R:R" },
                                { id: "pct", label: "%" },
                              ] as const
                            ).map((m) => (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() =>
                                  setCustomRisk((prev) => ({
                                    ...prev,
                                    mode: m.id,
                                    pipSize: prev.pipSize || suggestPipSize(symbol),
                                  }))
                                }
                                className={`rounded-md px-2 py-0.5 text-[10px] font-bold transition ${
                                  customRisk.mode === m.id
                                    ? "bg-gold/20 text-gold"
                                    : "text-zinc-500 hover:text-white"
                                }`}
                              >
                                {m.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-3 gap-2.5">
                        <div>
                          <label className="block text-[10px] uppercase text-zinc-500">
                            {broker === "mt5" ? "Lotes" : "Cantidad"}
                          </label>
                          <input
                            type="number"
                            step="any"
                            min="0"
                            value={quantity}
                            onChange={(e) => setQuantity(e.target.value)}
                            className={`${flatInput} font-mono`}
                          />
                        </div>
                        {customRisk.mode === "pct" ? (
                          <>
                            <div>
                              <label className="block text-[10px] uppercase text-zinc-500">SL %</label>
                              <input
                                type="number"
                                step="any"
                                min="0"
                                value={stopLoss}
                                onChange={(e) => setStopLoss(e.target.value)}
                                className={`${flatInput} font-mono focus:border-red-500`}
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] uppercase text-zinc-500">TP %</label>
                              <input
                                type="number"
                                step="any"
                                min="0"
                                value={takeProfit}
                                onChange={(e) => setTakeProfit(e.target.value)}
                                className={`${flatInput} font-mono focus:border-emerald-500`}
                              />
                            </div>
                          </>
                        ) : customRisk.mode === "rr" ? (
                          <>
                            <div>
                              <label className="block text-[10px] uppercase text-zinc-500">SL (pips)</label>
                              <input
                                type="number"
                                step="any"
                                min="1"
                                value={customRisk.slPips}
                                onChange={(e) =>
                                  setCustomRisk((prev) => ({ ...prev, slPips: e.target.value }))
                                }
                                className={`${flatInput} font-mono focus:border-red-500`}
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] uppercase text-zinc-500">Ratio 1:X</label>
                              <input
                                type="number"
                                step="0.5"
                                min="0.5"
                                value={customRisk.rrRatio}
                                onChange={(e) =>
                                  setCustomRisk((prev) => ({ ...prev, rrRatio: e.target.value }))
                                }
                                className={`${flatInput} font-mono focus:border-emerald-500`}
                              />
                            </div>
                          </>
                        ) : (
                          <>
                            <div>
                              <label className="block text-[10px] uppercase text-zinc-500">SL (pips)</label>
                              <input
                                type="number"
                                step="any"
                                min="1"
                                value={customRisk.slPips}
                                onChange={(e) =>
                                  setCustomRisk((prev) => ({ ...prev, slPips: e.target.value }))
                                }
                                className={`${flatInput} font-mono focus:border-red-500`}
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] uppercase text-zinc-500">TP (pips)</label>
                              <input
                                type="number"
                                step="any"
                                min="0"
                                value={customRisk.tpPips}
                                onChange={(e) =>
                                  setCustomRisk((prev) => ({ ...prev, tpPips: e.target.value }))
                                }
                                className={`${flatInput} font-mono focus:border-emerald-500`}
                              />
                            </div>
                          </>
                        )}
                      </div>

                      {!activeJcPreset && (
                        <>
                          {customRisk.mode !== "pct" && (
                            <div className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-black/35 px-2.5 py-1.5 text-[10px]">
                              <span className="text-zinc-400">
                                {customRisk.mode === "rr"
                                  ? `TP calculado: ${(posNum(customRisk.slPips, 30) * posNum(customRisk.rrRatio, 2)).toFixed(1)} pips`
                                  : `1 pip en ${formatMarketPair(symbol)}:`}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <span className="text-zinc-500">1 pip =</span>
                                <input
                                  type="number"
                                  step="any"
                                  min="0.00001"
                                  value={customRisk.pipSize}
                                  onChange={(e) =>
                                    setCustomRisk((prev) => ({ ...prev, pipSize: e.target.value }))
                                  }
                                  className="w-16 border-b border-white/20 bg-transparent text-right font-mono text-xs text-white outline-none focus:border-gold"
                                />
                              </div>
                            </div>
                          )}

                          {/* Break Even y Trailing / Candado */}
                          <div className="space-y-2.5 border-t border-white/[0.06] pt-3">
                            <span className="block text-[9px] font-bold uppercase tracking-widest text-emerald-400">
                              Break Even &amp; Trailing / Candado
                            </span>
                            <div className="grid grid-cols-2 gap-2.5">
                              <div>
                                <label className="block text-[9px] uppercase text-zinc-500">
                                  BE al ganar (pips)
                                </label>
                                <input
                                  type="number"
                                  min="0"
                                  placeholder="0 = off"
                                  value={customRisk.breakEvenTriggerPips}
                                  onChange={(e) =>
                                    setCustomRisk((prev) => ({
                                      ...prev,
                                      breakEvenTriggerPips: e.target.value,
                                    }))
                                  }
                                  className={`${flatInput} font-mono`}
                                />
                              </div>
                              <div>
                                <label className="block text-[9px] uppercase text-zinc-500">
                                  Asegurar (+pips)
                                </label>
                                <input
                                  type="number"
                                  min="0"
                                  value={customRisk.breakEvenOffsetPips}
                                  onChange={(e) =>
                                    setCustomRisk((prev) => ({
                                      ...prev,
                                      breakEvenOffsetPips: e.target.value,
                                    }))
                                  }
                                  className={`${flatInput} font-mono`}
                                />
                              </div>
                              <div>
                                <label className="block text-[9px] uppercase text-zinc-500">
                                  Candado al ganar (pips)
                                </label>
                                <input
                                  type="number"
                                  min="0"
                                  placeholder="0 = off"
                                  value={customRisk.trailingTriggerPips}
                                  onChange={(e) =>
                                    setCustomRisk((prev) => ({
                                      ...prev,
                                      trailingTriggerPips: e.target.value,
                                    }))
                                  }
                                  className={`${flatInput} font-mono`}
                                />
                              </div>
                              <div>
                                <label className="block text-[9px] uppercase text-zinc-500">
                                  Paso candado (pips)
                                </label>
                                <input
                                  type="number"
                                  min="1"
                                  value={customRisk.trailingStepPips}
                                  onChange={(e) =>
                                    setCustomRisk((prev) => ({
                                      ...prev,
                                      trailingStepPips: e.target.value,
                                    }))
                                  }
                                  className={`${flatInput} font-mono`}
                                />
                              </div>
                            </div>
                          </div>

                          {/* Límites diarios de protección */}
                          <div className="space-y-2 border-t border-white/[0.06] pt-3">
                            <span className="block text-[9px] font-bold uppercase tracking-widest text-zinc-400">
                              Límites diarios (0 = libre)
                            </span>
                            <div className="grid grid-cols-3 gap-2">
                              <div>
                                <label className="block text-[9px] uppercase text-zinc-500">Cupo/día</label>
                                <input
                                  type="number"
                                  min="0"
                                  max="50"
                                  value={customRisk.dailyQuota}
                                  onChange={(e) =>
                                    setCustomRisk((prev) => ({ ...prev, dailyQuota: e.target.value }))
                                  }
                                  className={`${flatInput} font-mono`}
                                />
                              </div>
                              <div>
                                <label className="block text-[9px] uppercase text-zinc-500">Máx SL</label>
                                <input
                                  type="number"
                                  min="0"
                                  max="20"
                                  value={customRisk.maxConsecutiveLosses}
                                  onChange={(e) =>
                                    setCustomRisk((prev) => ({
                                      ...prev,
                                      maxConsecutiveLosses: e.target.value,
                                    }))
                                  }
                                  className={`${flatInput} font-mono`}
                                />
                              </div>
                              <div>
                                <label className="block text-[9px] uppercase text-zinc-500">Pausa (m)</label>
                                <input
                                  type="number"
                                  min="0"
                                  value={customRisk.cooldownAfterSlMin}
                                  onChange={(e) =>
                                    setCustomRisk((prev) => ({
                                      ...prev,
                                      cooldownAfterSlMin: e.target.value,
                                    }))
                                  }
                                  className={`${flatInput} font-mono`}
                                />
                              </div>
                            </div>
                          </div>
                        </>
                      )}
                    </section>
                    )}
                  </div>
                )}

                {/* PESTAÑA 4: CRONÓMETRO, SESIONES Y CIERRE PROGRAMADO */}
                {editTab === "schedule" && (
                  <section className="space-y-3.5 rounded-xl border border-sky-400/30 bg-sky-500/[0.03] p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-widest text-sky-400">
                          Cronómetro y Sesiones
                        </span>
                        <div className="font-mono text-[10px] text-zinc-400">
                          Hora actual: {liveSchedule.clockText} {liveSchedule.tzShort}
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={useSchedule}
                        onClick={() => {
                          autoSnapRef.current = true;
                          setUseSchedule((v) => !v);
                        }}
                        className={`relative h-5 w-9 rounded-full transition-colors ${
                          useSchedule ? "bg-sky-500" : "bg-zinc-700"
                        }`}
                      >
                        <span
                          className={`block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                            useSchedule ? "translate-x-[18px]" : "translate-x-[3px]"
                          }`}
                        />
                      </button>
                    </div>

                    {/* Tarjeta de cuenta regresiva en vivo */}
                    <div
                      className={`flex items-center justify-between rounded-xl border px-3 py-2.5 ${
                        !useSchedule
                          ? "border-white/[0.06] bg-black/30 text-zinc-500"
                          : liveSchedule.inSession
                            ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                            : "border-sky-500/30 bg-sky-500/10 text-sky-300"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            !useSchedule
                              ? "bg-zinc-600"
                              : liveSchedule.inSession
                                ? "bg-emerald-400 animate-pulse"
                                : "bg-sky-400"
                          }`}
                        />
                        <span className="text-[11px] font-semibold">
                          {!useSchedule
                            ? "Sin restricción (24/7)"
                            : liveSchedule.inSession
                              ? "EN SESIÓN ACTIVA"
                              : "EN ESPERA"}
                        </span>
                      </div>
                      {useSchedule && (
                        <div className="text-right font-mono">
                          <div className="text-[9px] uppercase opacity-75">
                            {liveSchedule.countdownLabel}
                          </div>
                          <div className="text-xs font-bold">{liveSchedule.countdownText}</div>
                        </div>
                      )}
                    </div>

                    {/* Presets rápidos de sesión (1 clic) */}
                    <div>
                      <span className="block text-[9px] font-semibold uppercase tracking-wider text-zinc-500">
                        Sesiones rápidas
                      </span>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {SESSION_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              autoSnapRef.current = true;
                              setUseSchedule(true);
                              setScheduleTimezone(preset.timezone);
                              setScheduleWindows(preset.windows.map((w) => ({ ...w })));
                              setActiveDays([...preset.days]);
                              setAutoCloseAt(preset.autoCloseAt || "");
                            }}
                            className="rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1 text-[10px] font-semibold text-zinc-300 transition hover:border-sky-400/50 hover:bg-sky-500/12 hover:text-sky-200"
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {useSchedule && (
                      <div className="space-y-3 border-t border-white/[0.07] pt-3">
                        {/* Zona horaria */}
                        <div>
                          <label className="block text-[10px] uppercase text-zinc-500">Zona horaria</label>
                          <select
                            value={scheduleTimezone}
                            onChange={(e) =>
                              setScheduleTimezone(e.target.value as ScheduleTimezoneId)
                            }
                            className={flatSelect}
                          >
                            {TIMEZONE_OPTIONS.map((tz) => (
                              <option key={tz.id} value={tz.id} className="bg-[#0b0b0f]">
                                {tz.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Ventanas horarias HH:MM (hasta 2) */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] uppercase text-zinc-500">
                              Ventanas operativas ({scheduleWindows.length}/2)
                            </span>
                            {scheduleWindows.length < 2 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setScheduleWindows((prev) => [
                                    ...prev,
                                    { start: "13:00", end: "16:00" },
                                  ])
                                }
                                className="text-[10px] font-semibold text-sky-400 hover:underline"
                              >
                                + 2.ª ventana
                              </button>
                            )}
                          </div>

                          {scheduleWindows.map((win, idx) => (
                            <div
                              key={`win-${idx}`}
                              className="flex items-center gap-2 rounded-lg border border-white/[0.07] bg-black/35 px-2.5 py-2"
                            >
                              <div className="flex-1">
                                <label className="block text-[9px] text-zinc-500">Inicio</label>
                                <input
                                  type="time"
                                  value={win.start}
                                  onChange={(e) =>
                                    setScheduleWindows((prev) =>
                                      prev.map((w, i) =>
                                        i === idx ? { ...w, start: e.target.value } : w
                                      )
                                    )
                                  }
                                  className="mt-0.5 w-full bg-transparent font-mono text-xs text-white outline-none"
                                />
                              </div>
                              <span className="text-zinc-600">→</span>
                              <div className="flex-1">
                                <label className="block text-[9px] text-zinc-500">Fin</label>
                                <input
                                  type="time"
                                  value={win.end === "24:00" ? "23:59" : win.end}
                                  onChange={(e) =>
                                    setScheduleWindows((prev) =>
                                      prev.map((w, i) =>
                                        i === idx ? { ...w, end: e.target.value } : w
                                      )
                                    )
                                  }
                                  className="mt-0.5 w-full bg-transparent font-mono text-xs text-white outline-none"
                                />
                              </div>
                              {scheduleWindows.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setScheduleWindows((prev) => prev.filter((_, i) => i !== idx))
                                  }
                                  className="text-xs text-zinc-500 hover:text-red-400"
                                  title="Quitar ventana"
                                >
                                  ×
                                </button>
                              )}
                            </div>
                          ))}
                        </div>

                        {/* Días activos */}
                        <div>
                          <span className="block text-[10px] uppercase text-zinc-500">Días activos</span>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {DAYS.map((d) => {
                              const active = activeDays.includes(d.id);
                              return (
                                <button
                                  key={d.id}
                                  type="button"
                                  onClick={() =>
                                    setActiveDays((prev) =>
                                      prev.includes(d.id)
                                        ? prev.filter((x) => x !== d.id)
                                        : [...prev, d.id]
                                    )
                                  }
                                  className={`flex h-7 w-7 items-center justify-center rounded-lg font-mono text-[11px] font-bold transition ${
                                    active
                                      ? "border border-sky-400/50 bg-sky-500/20 text-sky-300"
                                      : "bg-white/[0.04] text-zinc-500 hover:text-white"
                                  }`}
                                >
                                  {d.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Cierre programado + Cronómetro máximo por trade */}
                        <div className="grid grid-cols-2 gap-2.5 border-t border-white/[0.07] pt-3">
                          <div>
                            <label className="block text-[9px] uppercase text-zinc-500">
                              Cierre diario (HH:MM)
                            </label>
                            <input
                              type="time"
                              value={autoCloseAt}
                              onChange={(e) => setAutoCloseAt(e.target.value)}
                              className={`${flatInput} font-mono`}
                            />
                          </div>
                          <div>
                            <label className="block text-[9px] uppercase text-zinc-500">
                              Máx. por trade (min)
                            </label>
                            <input
                              type="number"
                              min="0"
                              placeholder="0 = libre"
                              value={maxTradeDurationMin}
                              onChange={(e) => setMaxTradeDurationMin(e.target.value)}
                              className={`${flatInput} font-mono`}
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </section>
                )}

                {/* ACCIONES FINALES DEL EDITOR */}
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={saving || !hasExecutableNodes}
                    className="flex-1 rounded-xl bg-gold py-2.5 text-xs font-bold text-black transition hover:bg-gold-light disabled:opacity-40"
                  >
                    {saving ? "Guardando..." : editingId ? "Guardar cambios" : "Guardar estrategia"}
                  </button>
                  {editingId && (
                    <button
                      type="button"
                      disabled={saving || !hasExecutableNodes}
                      onClick={() => void handleSaveAsCopy()}
                      className="rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2.5 text-xs font-semibold text-zinc-200 transition hover:border-white/30 hover:text-white disabled:opacity-40"
                      title="Guardar una copia nueva sin modificar esta"
                    >
                      Duplicar
                    </button>
                  )}
                </div>
              </div>
            )}

            {rightMode === "saved" && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      startNewStrategy(false);
                      setRightMode("edit");
                    }}
                    className="rounded-xl border border-gold/40 bg-gold/10 py-2 text-[11px] font-bold text-gold transition hover:bg-gold/20"
                  >
                    + Nueva estrategia
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      startNewStrategy(true);
                      setRightMode("options");
                    }}
                    className="rounded-xl border border-indigo-400/40 bg-indigo-500/15 py-2 text-[11px] font-bold text-indigo-300 transition hover:bg-indigo-500/25"
                  >
                    + Nuevo árbol
                  </button>
                </div>

                {loadingStrategies ? (
                  <p className="py-4 text-center text-xs text-zinc-500">Cargando...</p>
                ) : strategies.length === 0 ? (
                  <p className="py-6 text-center text-xs text-zinc-500">
                    Aún no tienes estrategias guardadas. Pulsa + Nueva estrategia para crear una.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    <p className="px-0.5 text-[10px] text-zinc-500">
                      Arrastra cualquier estrategia a la gráfica para encajarla automáticamente en el árbol.
                    </p>
                    {strategies.map((st) => {
                      const cfg = (st.config || {}) as unknown as Record<string, unknown>;
                      const isCurrent = editingId === st.id;
                      const jcPreset = cfg.jcPreset
                        ? getJcPresetClient(String(cfg.jcPreset))
                        : undefined;
                      const isTree =
                        cfg.type === "thought_tree" ||
                        (Array.isArray(cfg.subStrategies) && cfg.subStrategies.length > 0);
                      const inTree = subStrategies.some((s) => s.strategyId === st.id);
                      return (
                        <div
                          key={st.id}
                          draggable={!isCurrent}
                          onDoubleClick={(e) => {
                            if ((e.target as HTMLElement).closest("button")) return;
                            loadStrategyToCanvas(st);
                          }}
                          onDragStart={(e) => {
                            if (isCurrent) return;
                            e.dataTransfer.setData(DRAG_SUB_MIME, String(st.id));
                            e.dataTransfer.effectAllowed = "copy";
                          }}
                          title="Arrastra al árbol o haz doble clic para abrir"
                          className={`group flex select-none items-center justify-between gap-2 rounded-xl border px-2.5 py-2 transition ${
                            isCurrent
                              ? "border-gold/50 bg-gold/[0.07]"
                              : "cursor-grab border-white/[0.07] bg-white/[0.02] hover:border-indigo-400/40 hover:bg-white/[0.04] active:cursor-grabbing"
                          }`}
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-2">
                            {/* Handle de arrastre */}
                            <span
                              className={`shrink-0 text-zinc-600 transition ${
                                isCurrent ? "opacity-20" : "group-hover:text-indigo-300"
                              }`}
                              title={isCurrent ? "Abierta actualmente" : "Arrastra a la gráfica"}
                            >
                              <svg className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="currentColor">
                                <circle cx="5" cy="4" r="1.2" />
                                <circle cx="11" cy="4" r="1.2" />
                                <circle cx="5" cy="8" r="1.2" />
                                <circle cx="11" cy="8" r="1.2" />
                                <circle cx="5" cy="12" r="1.2" />
                                <circle cx="11" cy="12" r="1.2" />
                              </svg>
                            </span>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                {jcPreset && (
                                  <span className="shrink-0 rounded bg-gold/15 px-1 py-0.5 font-mono text-[8px] font-bold text-gold">
                                    {jcPreset.tag}
                                  </span>
                                )}
                                {isTree && (
                                  <span className="shrink-0 rounded bg-indigo-500/20 px-1 py-0.5 font-mono text-[8px] font-bold text-indigo-300">
                                    ÁRBOL
                                  </span>
                                )}
                                <span
                                  className={`truncate text-xs font-semibold ${
                                    isCurrent ? "text-gold" : "text-white"
                                  }`}
                                >
                                  {st.name}
                                </span>
                              </div>
                              <div className="mt-0.5 font-mono text-[10px] text-zinc-500">
                                {formatMarketPair(String(cfg.symbol || "BTCUSDT"))} ·{" "}
                                {String(cfg.interval || "15m")}
                              </div>
                            </div>
                          </div>

                          {/* Acciones solo iconos */}
                          <div className="flex shrink-0 items-center gap-1">
                            {!isCurrent && (
                              <button
                                type="button"
                                onClick={() => addSubStrategyToTree(st)}
                                className={`flex h-7 w-7 items-center justify-center rounded-lg border transition ${
                                  inTree
                                    ? "border-indigo-400/50 bg-indigo-500/20 text-indigo-200"
                                    : "border-white/10 bg-white/[0.03] text-indigo-300 hover:border-indigo-400/50 hover:bg-indigo-500/15"
                                }`}
                                title={inTree ? "Ya está en este árbol" : "Agregar automáticamente a la gráfica"}
                                aria-label="Agregar a la gráfica"
                              >
                                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2}>
                                  <path strokeLinecap="round" d="M12 5v14M5 12h14" />
                                </svg>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                loadStrategyToCanvas(st);
                                setPanelOpen(true);
                                setRightMode("edit");
                              }}
                              className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-zinc-300 transition hover:border-gold/50 hover:bg-gold/15 hover:text-gold"
                              title="Editar estrategia"
                              aria-label="Editar estrategia"
                            >
                              <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 3.487a2.1 2.1 0 113 2.97L8.25 18.07 4 19l.93-4.25L16.862 3.487z" />
                              </svg>
                            </button>

                            <button
                              type="button"
                              role="switch"
                              aria-checked={st.isActive}
                              onClick={() => void onToggleStrategy(st)}
                              title={st.isActive ? "Pausar bot 24/7" : "Activar bot 24/7"}
                              className={`relative ml-0.5 h-4 w-7 rounded-full transition-colors ${
                                st.isActive ? "bg-emerald-500" : "bg-zinc-700"
                              }`}
                            >
                              <span
                                className={`block h-3 w-3 rounded-full bg-white transition-transform ${
                                  st.isActive ? "translate-x-[14px]" : "translate-x-[2px]"
                                }`}
                              />
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                void onDeleteStrategy(st).then(() => {
                                  if (editingId === st.id) setEditingId(null);
                                });
                              }}
                              className="flex h-6 w-6 items-center justify-center rounded-md text-xs text-zinc-600 transition hover:bg-red-500/10 hover:text-red-400"
                              title="Eliminar"
                              aria-label="Eliminar"
                            >
                              ×
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>
      )}
      <LiveBotMonitorModal
        strategy={liveMonitorStrategy}
        onClose={() => setLiveMonitorId(null)}
        onToggleStrategy={onToggleStrategy}
      />
    </form>
  );
}
