"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import type { BacktestResult, BrokerAccountPublic, StrategyRecord } from "@/lib/api";
import {
  defaultSymbolForBroker,
  formatMarketPair,
  getMarketsForBroker,
} from "@/lib/markets";

export type BlockOperator = "<" | "<=" | ">" | ">=" | "cross_above" | "cross_below";

export interface RuleBlock {
  id: string;
  zone: "entry" | "exit";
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
    | "bollinger_lower";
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
  | { kind: "schedule" }
  | { kind: "risk" };

const NODE_W = 216;
const NODE_H = 82;

const INTERVALS = ["1m", "5m", "15m", "1h", "4h"] as const;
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
];

const COMPARE_OPTIONS: Array<{ id: RuleBlock["compareIndicator"]; label: string; short: string }> = [
  { id: "emaSlow", label: "EMA Lenta", short: "EMA Lent." },
  { id: "emaFast", label: "EMA Rápida", short: "EMA Ráp." },
  { id: "sma", label: "SMA", short: "SMA" },
  { id: "macd_signal", label: "Señal MACD", short: "Señal" },
  { id: "bollinger_lower", label: "Bollinger Inferior", short: "BB Inf." },
  { id: "bollinger_middle", label: "Bollinger Media", short: "BB Med." },
  { id: "bollinger_upper", label: "Bollinger Superior", short: "BB Sup." },
  { id: "price", label: "Precio actual", short: "Precio" },
];

const OPERATOR_OPTIONS: Array<{ id: BlockOperator; label: string; short: string }> = [
  { id: "<", label: "Menor que (<)", short: "<" },
  { id: "<=", label: "Menor o igual (≤)", short: "≤" },
  { id: ">", label: "Mayor que (>)", short: ">" },
  { id: ">=", label: "Mayor o igual (≥)", short: "≥" },
  { id: "cross_above", label: "Cruza hacia arriba (↗)", short: "↗" },
  { id: "cross_below", label: "Cruza hacia abajo (↘)", short: "↘" },
];

// ESTRICTAMENTE 5 NODOS FUNCIONABLES
type FunctionalNodeOption = {
  id: string;
  label: string;
  formula: string;
  tone: "emerald" | "sky";
  kind: "rule" | "schedule";
  rule?: Omit<RuleBlock, "id">;
};

const FIVE_FUNCTIONAL_NODES: FunctionalNodeOption[] = [
  {
    id: "fn-rsi",
    label: "1. RSI",
    formula: "RSI < 30",
    tone: "emerald",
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
    label: "2. Cruce EMA",
    formula: "EMA Ráp. ↗ EMA Lent.",
    tone: "emerald",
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
    label: "3. MACD",
    formula: "MACD ↗ Señal",
    tone: "emerald",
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
    label: "4. Bollinger",
    formula: "Precio < BB Inf.",
    tone: "emerald",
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
  {
    id: "fn-schedule",
    label: "5. Horario UTC",
    formula: "Horas y días",
    tone: "sky",
    kind: "schedule",
  },
];

const DRAG_MIME = "application/x-orion-fn-node";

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

function layoutVertical(keys: string[], width: number, rightPanelOpen: boolean): Record<string, NodePos> {
  const usableWidth = rightPanelOpen ? Math.max(360, width - 340) : width;
  const centerX = Math.max(32, Math.round((usableWidth - NODE_W) / 2));
  const map: Record<string, NodePos> = {};
  keys.forEach((key, idx) => {
    map[key] = { x: centerX, y: 78 + idx * 114 };
  });
  return map;
}

function parseConditionToRule(raw: Record<string, unknown>, zone: "entry" | "exit"): RuleBlock {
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
  const [broker, setBroker] = useState("binance");
  const [brokerAccountId, setBrokerAccountId] = useState("");
  const [symbol, setSymbol] = useState("BTCUSDT");
  const [interval, setInterval] = useState("15m");
  const [logic, setLogic] = useState<"AND" | "OR">("AND");
  const [quantity, setQuantity] = useState("0.001");
  const [stopLoss, setStopLoss] = useState("2");
  const [takeProfit, setTakeProfit] = useState("4");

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
  const [startHour, setStartHour] = useState("8");
  const [endHour, setEndHour] = useState("20");
  const [activeDays, setActiveDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [params, setParams] = useState<IndicatorParams>(DEFAULT_PARAMS);

  const [panelOpen, setPanelOpen] = useState(true);
  const [rightMode, setRightMode] = useState<"options" | "edit" | "saved">("options");
  const [selectedNode, setSelectedNode] = useState<SelectedNode>({ kind: "rule", id: "e1" });
  const [canvasDragActive, setCanvasDragActive] = useState(false);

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
  const exitRules = useMemo(() => rules.filter((r) => r.zone === "exit"), [rules]);

  const orderedNodes = useMemo(() => {
    const list: Array<{
      key: string;
      select: SelectedNode;
      badge: string;
      title: string;
      subtitle: string;
      tone: "gold" | "emerald" | "red" | "sky";
      removable?: boolean;
      onRemove?: () => void;
    }> = [];

    list.push({
      key: "market",
      select: { kind: "market" },
      badge: "Mercado",
      title: formatMarketPair(symbol),
      subtitle: `${broker.toUpperCase()} · ${interval}`,
      tone: "gold",
    });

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
      return "Condicional";
    };

    for (const r of entryRules) {
      list.push({
        key: `rule:${r.id}`,
        select: { kind: "rule", id: r.id },
        badge: "Entrada",
        title: formatRuleShort(r),
        subtitle: ruleSubtitle(r),
        tone: "emerald",
        removable: true,
        onRemove: () => removeRule(r.id),
      });
    }

    if (useSchedule) {
      list.push({
        key: "schedule",
        select: { kind: "schedule" },
        badge: "Horario",
        title: `${startHour}:00 – ${endHour}:00 UTC`,
        subtitle: `${activeDays.length} días activos`,
        tone: "sky",
        removable: true,
        onRemove: () => {
          setUseSchedule(false);
          setSelectedNode({ kind: "market" });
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

    list.push({
      key: "risk",
      select: { kind: "risk" },
      badge: "Ejecutar",
      title: `${quantity} ${broker === "mt5" ? "lotes" : formatMarketPair(symbol).split("/")[0]}`,
      subtitle: `SL ${stopLoss}% · TP ${takeProfit}%`,
      tone: "gold",
    });

    return list;
  }, [
    symbol,
    broker,
    interval,
    entryRules,
    exitRules,
    params,
    useSchedule,
    startHour,
    endHour,
    activeDays.length,
    quantity,
    stopLoss,
    takeProfit,
  ]);

  // Posicionar nodos nuevos automáticamente si no tienen posición aún
  useEffect(() => {
    setPositions((prev) => {
      const width = canvasRef.current?.clientWidth || 1000;
      const usableW = panelOpen ? Math.max(360, width - 340) : width;
      const centerX = Math.max(32, Math.round((usableW - NODE_W) / 2));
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
    setPositions(layoutVertical(orderedNodes.map((n) => n.key), width, true));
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
    };
  }, [rules]);

  function startNewStrategy() {
    setEditingId(null);
    setName(`Estrategia ${strategies.length + 1}`);
    setBroker("binance");
    setBrokerAccountId("");
    setSymbol("BTCUSDT");
    setInterval("15m");
    setLogic("AND");
    setQuantity("0.001");
    setStopLoss("2");
    setTakeProfit("4");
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
    setPositions(layoutVertical(["market", `rule:${e1.id}`, `rule:${x1.id}`, "risk"], width, panelOpen));
    setSelectedNode({ kind: "rule", id: e1.id });
    setRightMode("options");
    setPanelOpen(true);
  }

  function loadStrategyToCanvas(item: StrategyRecord) {
    const cfg = (item.config || {}) as unknown as Record<string, unknown>;
    const inds = (cfg.indicators || {}) as Record<string, Record<string, unknown>>;
    const loadedEntry = Array.isArray(cfg.entryConditions)
      ? cfg.entryConditions.map((c) => parseConditionToRule(c as Record<string, unknown>, "entry"))
      : [];
    const loadedExit = Array.isArray(cfg.exitConditions)
      ? cfg.exitConditions.map((c) => parseConditionToRule(c as Record<string, unknown>, "exit"))
      : [];
    const tf = cfg.timeFilter as { activeHours?: Array<{ start?: number; end?: number }>; activeDays?: number[] } | undefined;

    setEditingId(item.id);
    setName(item.name);
    setBroker(String(cfg.broker || "binance"));
    setBrokerAccountId(cfg.brokerAccountId ? String(cfg.brokerAccountId) : "");
    setSymbol(String(cfg.symbol || "BTCUSDT"));
    setInterval(String(cfg.interval || "15m"));
    setLogic(cfg.logic === "OR" ? "OR" : "AND");
    setQuantity(String(cfg.quantity ?? "0.001"));
    setStopLoss(String(cfg.stop_loss_pct ?? "2"));
    setTakeProfit(String(cfg.take_profit_pct ?? "4"));
    setRules([...loadedEntry, ...loadedExit]);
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
    });

    const hasSchedule = Boolean(tf && (tf.activeHours?.length || tf.activeDays?.length));
    if (hasSchedule && tf) {
      setUseSchedule(true);
      setStartHour(String(tf.activeHours?.[0]?.start ?? 8));
      setEndHour(String(tf.activeHours?.[0]?.end ?? 20));
      setActiveDays(tf.activeDays?.length ? tf.activeDays : [1, 2, 3, 4, 5]);
    } else {
      setUseSchedule(false);
    }

    const keys = [
      "market",
      ...loadedEntry.map((r) => `rule:${r.id}`),
      ...(hasSchedule ? ["schedule"] : []),
      ...loadedExit.map((r) => `rule:${r.id}`),
      "risk",
    ];
    const width = canvasRef.current?.clientWidth || 1000;
    setPositions(layoutVertical(keys, width, panelOpen));
    setSelectedNode({ kind: "market" });
    setRightMode("edit");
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

  function addFunctionalNode(opt: FunctionalNodeOption, dropPos?: NodePos) {
    if (opt.kind === "schedule") {
      setUseSchedule(true);
      if (dropPos) setPositions((prev) => ({ ...prev, schedule: dropPos }));
      setSelectedNode({ kind: "schedule" });
      setRightMode("edit");
      setPanelOpen(true);
      return;
    }
    if (!opt.rule) return;
    const created: RuleBlock = { id: uid(), ...opt.rule };
    setRules((prev) => [...prev, created]);
    const key = `rule:${created.id}`;
    if (dropPos) {
      setPositions((prev) => ({ ...prev, [key]: dropPos }));
    } else {
      const width = canvasRef.current?.clientWidth || 1000;
      const usableW = panelOpen ? Math.max(360, width - 340) : width;
      const x = Math.max(32, Math.round((usableW - NODE_W) / 2) + (rules.length % 2 === 0 ? 50 : -50));
      const y = Math.min(460, 150 + rules.length * 76);
      setPositions((prev) => ({ ...prev, [key]: { x, y } }));
    }
    setSelectedNode({ kind: "rule", id: created.id });
    setRightMode("edit");
    setPanelOpen(true);
  }

  function updateRule(id: string, patch: Partial<RuleBlock>) {
    setRules((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  function removeRule(id: string) {
    setRules((prev) => prev.filter((r) => r.id !== id));
    setPositions((prev) => {
      const next = { ...prev };
      delete next[`rule:${id}`];
      return next;
    });
    if (selectedNode.kind === "rule" && selectedNode.id === id) {
      setSelectedNode({ kind: "market" });
      setRightMode("options");
    }
  }

  function handleCanvasDrop(e: React.DragEvent) {
    e.preventDefault();
    setCanvasDragActive(false);
    const optId = e.dataTransfer.getData(DRAG_MIME);
    const opt = FIVE_FUNCTIONAL_NODES.find((p) => p.id === optId);
    if (!opt) return;

    const rect = canvasRef.current?.getBoundingClientRect();
    let dropPos: NodePos | undefined;
    if (rect) {
      const x = Math.max(16, Math.min(rect.width - NODE_W - 16, Math.round(e.clientX - rect.left - NODE_W / 2)));
      const y = Math.max(64, Math.min(rect.height - NODE_H - 60, Math.round(e.clientY - rect.top - NODE_H / 2)));
      dropPos = { x, y };
    }
    addFunctionalNode(opt, dropPos);
  }

  const summaryText = useMemo(() => {
    const joiner = logic === "AND" ? " Y " : " O ";
    const entryDesc = entryRules.length ? entryRules.map(formatRuleShort).join(joiner) : "sin entrada";
    const exitDesc = exitRules.length ? exitRules.map(formatRuleShort).join(joiner) : "SL/TP";
    return `${formatMarketPair(symbol)} (${interval}) · Entra: ${entryDesc} · Sale: ${exitDesc} · SL ${stopLoss}% / TP ${takeProfit}%`;
  }, [entryRules, exitRules, logic, symbol, interval, stopLoss, takeProfit]);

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

    const toCondition = (b: RuleBlock) => ({
      indicator: b.indicator,
      operator: b.operator,
      value: b.targetType === "indicator" ? b.compareIndicator : anyNum(b.numberValue, 0),
    });

    const config: Record<string, unknown> = {
      type: "indicator_combination",
      broker,
      symbol,
      interval,
      quantity: posNum(quantity, broker === "mt5" ? 0.1 : 0.001),
      stop_loss_pct: posNum(stopLoss, 2),
      take_profit_pct: posNum(takeProfit, 4),
      logic,
      indicators,
      entryConditions: entryRules.map(toCondition),
      exitConditions: exitRules.map(toCondition),
      brokerAccountId: brokerAccountId ? Number(brokerAccountId) : null,
      timeFilter: useSchedule
        ? {
            activeHours: [
              {
                start: Math.max(0, Math.min(23, Math.floor(anyNum(startHour, 8)))),
                end: Math.max(1, Math.min(24, Math.floor(anyNum(endHour, 20)))),
              },
            ],
            activeDays,
            timezone: "UTC",
          }
        : null,
    };

    return {
      editingId,
      name: name.trim() || `Bot ${formatMarketPair(symbol)}`,
      description: summaryText,
      broker,
      symbol,
      interval,
      config,
    };
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (entryRules.length === 0) return;
    const saved = await onSave(compilePayload());
    if (saved) setEditingId(saved.id);
  }

  const activeRule = useMemo(() => {
    if (selectedNode.kind !== "rule") return null;
    return rules.find((r) => r.id === selectedNode.id) || null;
  }, [selectedNode, rules]);

  const flatInput =
    "mt-1 w-full border-b border-white/15 bg-transparent py-1.5 text-xs font-medium text-white outline-none focus:border-gold";
  const flatSelect =
    "mt-1 w-full appearance-none border-b border-white/15 bg-transparent py-1.5 text-xs font-medium text-white outline-none focus:border-gold [color-scheme:dark]";

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      ref={canvasRef}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes(DRAG_MIME)) return;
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
      {/* FLOATING MINIMAL TOP BAR (No bulky headers or containers) */}
      <div className="pointer-events-none absolute inset-x-4 top-3 z-30 flex flex-wrap items-center justify-between gap-3">
        {/* Left: Bot Name + New Strategy */}
        <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-white/10 bg-[#0b0c12]/85 px-3 py-1.5 backdrop-blur-xl">
          <span className="h-2 w-2 rounded-full bg-gold" />
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nombre de la estrategia..."
            className="w-40 bg-transparent text-xs font-bold text-white outline-none placeholder:text-zinc-500 sm:w-52"
          />
          {editingId && (
            <span className="rounded bg-gold/15 px-1.5 py-0.5 font-mono text-[9px] font-bold text-gold">
              #{editingId}
            </span>
          )}
          <span className="h-3.5 w-px bg-white/10" />
          <button
            type="button"
            onClick={startNewStrategy}
            className="text-[11px] font-semibold text-gold transition hover:text-gold-light"
            title="Crear una nueva estrategia en blanco"
          >
            + Nueva
          </button>
        </div>

        {/* Right: Quick Controls */}
        <div className="pointer-events-auto flex items-center gap-2 pr-8">
          <button
            type="button"
            onClick={autoArrange}
            className="rounded-xl border border-white/10 bg-[#0b0c12]/85 px-3 py-1.5 text-xs font-medium text-zinc-300 backdrop-blur-xl transition hover:border-white/25 hover:text-white"
          >
            Ordenar
          </button>
          <button
            type="button"
            disabled={backtesting || broker === "mt5" || entryRules.length === 0}
            onClick={() => void onBacktest(compilePayload())}
            className="rounded-xl border border-white/10 bg-[#0b0c12]/85 px-3 py-1.5 text-xs font-semibold text-zinc-200 backdrop-blur-xl transition hover:border-gold/40 hover:text-gold disabled:opacity-35"
          >
            {backtesting ? "Probando..." : "Backtest"}
          </button>
          <button
            type="submit"
            disabled={saving || entryRules.length === 0}
            className="rounded-xl bg-gold px-4 py-1.5 text-xs font-bold text-black shadow-[0_0_20px_rgba(212,168,67,0.3)] transition hover:bg-gold-light disabled:opacity-40"
          >
            {saving ? "Guardando..." : editingId ? "Actualizar" : "Guardar"}
          </button>
          <button
            type="button"
            onClick={() => setPanelOpen((v) => !v)}
            className={`rounded-xl border px-3 py-1.5 text-xs font-semibold backdrop-blur-xl transition ${
              panelOpen
                ? "border-gold/40 bg-gold/15 text-gold"
                : "border-white/10 bg-[#0b0c12]/85 text-zinc-300 hover:text-white"
            }`}
          >
            {panelOpen ? "Ocultar panel" : "Nodos"}
          </button>
        </div>
      </div>

      {/* FLOATING BACKTEST RESULT PILL (only when a backtest ran) */}
      {backtest && (
        <div className="absolute left-4 top-16 z-30 flex flex-wrap items-center gap-4 rounded-xl border border-gold/30 bg-[#0b0c12]/92 px-4 py-2 text-xs backdrop-blur-xl shadow-xl">
          <span className="font-mono font-bold text-gold">
            {formatMarketPair(backtest.symbol)} · {backtest.interval}
          </span>
          <span className="text-zinc-400">
            Trades: <strong className="font-mono text-white">{backtest.trades.length}</strong>
          </span>
          <span className="text-zinc-400">
            Win: <strong className="font-mono text-white">{backtest.winRate}%</strong>
          </span>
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
              : toNode.tone === "red"
                ? "rgba(248,113,113,0.6)"
                : toNode.tone === "sky"
                  ? "rgba(56,189,248,0.6)"
                  : "rgba(212,168,67,0.6)";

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
          (node.select.kind === "rule" &&
            selectedNode.kind === "rule" &&
            node.select.id === selectedNode.id);

        const toneStyles = {
          gold: {
            ring: isSelected
              ? "border-gold bg-[#14120b] shadow-[0_0_26px_rgba(212,168,67,0.28)]"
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
              setSelectedNode(node.select);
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

      {/* FLOATING RIGHT PANEL (Nodes, Conditional Editor, Saved Strategies) */}
      {panelOpen && (
        <aside className="absolute right-12 top-16 bottom-16 z-30 flex w-[300px] max-w-[calc(100vw-4rem)] flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#0a0b10]/92 shadow-[0_20px_60px_rgba(0,0,0,0.75)] backdrop-blur-xl">
          {/* Panel Header Tabs */}
          <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-2.5 shrink-0">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setRightMode("options")}
                className={`relative pb-1 text-[11px] font-semibold transition ${
                  rightMode === "options" ? "text-gold" : "text-zinc-500 hover:text-white"
                }`}
              >
                Nodos (5)
                {rightMode === "options" && (
                  <span className="absolute inset-x-0 bottom-[-11px] h-[2px] bg-gold" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setRightMode("edit")}
                className={`relative pb-1 text-[11px] font-semibold transition ${
                  rightMode === "edit" ? "text-gold" : "text-zinc-500 hover:text-white"
                }`}
              >
                Editar
                {rightMode === "edit" && (
                  <span className="absolute inset-x-0 bottom-[-11px] h-[2px] bg-gold" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setRightMode("saved")}
                className={`relative pb-1 text-[11px] font-semibold transition ${
                  rightMode === "saved" ? "text-gold" : "text-zinc-500 hover:text-white"
                }`}
              >
                Bots ({strategies.length})
                {rightMode === "saved" && (
                  <span className="absolute inset-x-0 bottom-[-11px] h-[2px] bg-gold" />
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={() => setPanelOpen(false)}
              className="text-xs text-zinc-500 hover:text-white"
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
                  Clic o arrastra cualquiera de los 5 nodos al lienzo.
                </p>

                <div className="divide-y divide-white/[0.06]">
                  {FIVE_FUNCTIONAL_NODES.map((opt) => (
                    <div
                      key={opt.id}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData(DRAG_MIME, opt.id);
                        e.dataTransfer.effectAllowed = "copy";
                      }}
                      onClick={() => addFunctionalNode(opt)}
                      className="group flex cursor-grab items-center justify-between gap-2 py-2.5 transition hover:pl-1 active:cursor-grabbing"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              opt.tone === "sky" ? "bg-sky-400" : "bg-emerald-400"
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
                          opt.tone === "sky" ? "text-sky-400" : "text-emerald-400"
                        }`}
                      >
                        {opt.kind === "schedule" && useSchedule ? "Activo" : "+"}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="border-t border-white/[0.08] pt-3 space-y-2">
                  <span className="block text-[10px] font-bold uppercase tracking-widest text-zinc-500">
                    Unión entre condicionales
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
              <div className="space-y-4">
                {selectedNode.kind === "market" && (
                  <>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-gold">
                      Nodo · Mercado
                    </div>
                    <div>
                      <span className="block text-[10px] uppercase tracking-wider text-zinc-500">Broker</span>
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
                    <div>
                      <label className="block text-[10px] uppercase tracking-wider text-zinc-500">Símbolo</label>
                      <select value={symbol} onChange={(e) => setSymbol(e.target.value)} className={flatSelect}>
                        {strategyMarkets.map((m) => (
                          <option key={m.symbol} value={m.symbol} className="bg-[#0b0b0f]">
                            {formatMarketPair(m.symbol)} — {m.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <span className="block text-[10px] uppercase tracking-wider text-zinc-500">Temporalidad</span>
                      <div className="mt-1.5 flex items-center gap-3 border-b border-white/15">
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
                            {interval === tf && <span className="absolute inset-x-0 bottom-0 h-[2px] bg-gold" />}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase tracking-wider text-zinc-500">
                        Cuenta conectada
                      </label>
                      <select
                        value={brokerAccountId}
                        onChange={(e) => setBrokerAccountId(e.target.value)}
                        className={flatSelect}
                      >
                        <option value="" className="bg-[#0b0b0f]">
                          Principal de {broker.toUpperCase()}
                        </option>
                        {brokerAccounts.map((a) => (
                          <option key={a.id} value={a.id} className="bg-[#0b0b0f]">
                            {a.accountName}
                            {a.isPrimary ? " (Principal)" : ""}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}

                {activeRule && (
                  <>
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-[11px] font-bold uppercase tracking-wider ${
                          activeRule.zone === "entry" ? "text-emerald-400" : "text-red-400"
                        }`}
                      >
                        Editar condicional
                      </span>
                      <button
                        type="button"
                        onClick={() => removeRule(activeRule.id)}
                        className="text-[11px] font-semibold text-red-400/80 hover:text-red-400"
                      >
                        Eliminar nodo
                      </button>
                    </div>

                    <div>
                      <span className="block text-[10px] uppercase tracking-wider text-zinc-500">Acción</span>
                      <div className="mt-1.5 grid grid-cols-2 border-b border-white/15">
                        <button
                          type="button"
                          onClick={() => updateRule(activeRule.id, { zone: "entry" })}
                          className={`relative pb-1.5 text-xs font-bold transition ${
                            activeRule.zone === "entry" ? "text-emerald-400" : "text-zinc-500 hover:text-white"
                          }`}
                        >
                          Entrada
                          {activeRule.zone === "entry" && (
                            <span className="absolute inset-x-0 bottom-0 h-[2px] bg-emerald-400" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => updateRule(activeRule.id, { zone: "exit" })}
                          className={`relative pb-1.5 text-xs font-bold transition ${
                            activeRule.zone === "exit" ? "text-red-400" : "text-zinc-500 hover:text-white"
                          }`}
                        >
                          Salida
                          {activeRule.zone === "exit" && (
                            <span className="absolute inset-x-0 bottom-0 h-[2px] bg-red-400" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] uppercase tracking-wider text-zinc-500">Indicador</label>
                      <select
                        value={activeRule.indicator}
                        onChange={(e) =>
                          updateRule(activeRule.id, { indicator: e.target.value as RuleBlock["indicator"] })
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
                      <label className="block text-[10px] uppercase tracking-wider text-zinc-500">Operador</label>
                      <select
                        value={activeRule.operator}
                        onChange={(e) =>
                          updateRule(activeRule.id, { operator: e.target.value as BlockOperator })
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

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] uppercase tracking-wider text-zinc-500">Comparar con</span>
                        <div className="flex items-center gap-2 text-[11px]">
                          <button
                            type="button"
                            onClick={() => updateRule(activeRule.id, { targetType: "number" })}
                            className={activeRule.targetType === "number" ? "font-bold text-gold" : "text-zinc-500"}
                          >
                            Número
                          </button>
                          <button
                            type="button"
                            onClick={() => updateRule(activeRule.id, { targetType: "indicator" })}
                            className={activeRule.targetType === "indicator" ? "font-bold text-gold" : "text-zinc-500"}
                          >
                            Indicador
                          </button>
                        </div>
                      </div>

                      {activeRule.targetType === "number" ? (
                        <input
                          type="number"
                          step="any"
                          value={activeRule.numberValue}
                          onChange={(e) => updateRule(activeRule.id, { numberValue: e.target.value })}
                          className={`${flatInput} font-mono`}
                        />
                      ) : (
                        <select
                          value={activeRule.compareIndicator}
                          onChange={(e) =>
                            updateRule(activeRule.id, {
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

                    {activeRule.indicator === "rsi" && (
                      <div>
                        <label className="block text-[10px] uppercase text-zinc-500">Periodo RSI</label>
                        <input
                          type="number"
                          min="2"
                          value={params.rsiPeriod}
                          onChange={(e) => setParams((p) => ({ ...p, rsiPeriod: e.target.value }))}
                          className={`${flatInput} font-mono`}
                        />
                      </div>
                    )}

                    {(activeRule.indicator === "emaFast" ||
                      activeRule.indicator === "emaSlow" ||
                      (activeRule.targetType === "indicator" &&
                        (activeRule.compareIndicator === "emaFast" ||
                          activeRule.compareIndicator === "emaSlow"))) && (
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[10px] uppercase text-zinc-500">EMA Rápida</label>
                          <input
                            type="number"
                            min="2"
                            value={params.emaFast}
                            onChange={(e) => setParams((p) => ({ ...p, emaFast: e.target.value }))}
                            className={`${flatInput} font-mono`}
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] uppercase text-zinc-500">EMA Lenta</label>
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

                    {(activeRule.indicator === "sma" ||
                      (activeRule.targetType === "indicator" && activeRule.compareIndicator === "sma")) && (
                      <div>
                        <label className="block text-[10px] uppercase text-zinc-500">Periodo SMA</label>
                        <input
                          type="number"
                          min="2"
                          value={params.smaPeriod}
                          onChange={(e) => setParams((p) => ({ ...p, smaPeriod: e.target.value }))}
                          className={`${flatInput} font-mono`}
                        />
                      </div>
                    )}

                    {(activeRule.indicator.startsWith("macd") ||
                      (activeRule.targetType === "indicator" &&
                        activeRule.compareIndicator.startsWith("macd"))) && (
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[10px] text-zinc-500">Fast</label>
                          <input
                            type="number"
                            value={params.macdFast}
                            onChange={(e) => setParams((p) => ({ ...p, macdFast: e.target.value }))}
                            className={`${flatInput} font-mono`}
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-zinc-500">Slow</label>
                          <input
                            type="number"
                            value={params.macdSlow}
                            onChange={(e) => setParams((p) => ({ ...p, macdSlow: e.target.value }))}
                            className={`${flatInput} font-mono`}
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-zinc-500">Sig</label>
                          <input
                            type="number"
                            value={params.macdSignal}
                            onChange={(e) => setParams((p) => ({ ...p, macdSignal: e.target.value }))}
                            className={`${flatInput} font-mono`}
                          />
                        </div>
                      </div>
                    )}

                    {(activeRule.indicator.startsWith("bollinger") ||
                      (activeRule.targetType === "indicator" &&
                        activeRule.compareIndicator.startsWith("bollinger"))) && (
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[10px] text-zinc-500">Periodo BB</label>
                          <input
                            type="number"
                            value={params.bbPeriod}
                            onChange={(e) => setParams((p) => ({ ...p, bbPeriod: e.target.value }))}
                            className={`${flatInput} font-mono`}
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-zinc-500">Desviación</label>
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
                  </>
                )}

                {selectedNode.kind === "schedule" && (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
                        Nodo · Horario UTC
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setUseSchedule(false);
                          setRightMode("options");
                        }}
                        className="text-[11px] text-red-400/80 hover:text-red-400"
                      >
                        Eliminar
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10px] uppercase text-zinc-500">Inicio</label>
                        <input
                          type="number"
                          min="0"
                          max="23"
                          value={startHour}
                          onChange={(e) => setStartHour(e.target.value)}
                          className={`${flatInput} font-mono`}
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] uppercase text-zinc-500">Fin</label>
                        <input
                          type="number"
                          min="1"
                          max="24"
                          value={endHour}
                          onChange={(e) => setEndHour(e.target.value)}
                          className={`${flatInput} font-mono`}
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {DAYS.map((d) => {
                        const active = activeDays.includes(d.id);
                        return (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() =>
                              setActiveDays((prev) =>
                                prev.includes(d.id) ? prev.filter((x) => x !== d.id) : [...prev, d.id]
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
                  </>
                )}

                {selectedNode.kind === "risk" && (
                  <>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-gold">
                      Nodo · Ejecución
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase tracking-wider text-zinc-500">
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
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10px] uppercase text-zinc-500">Stop Loss %</label>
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
                        <label className="block text-[10px] uppercase text-zinc-500">Take Profit %</label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={takeProfit}
                          onChange={(e) => setTakeProfit(e.target.value)}
                          className={`${flatInput} font-mono focus:border-emerald-500`}
                        />
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {rightMode === "saved" && (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={startNewStrategy}
                  className="w-full rounded-xl border border-gold/40 bg-gold/10 py-2 text-xs font-bold text-gold transition hover:bg-gold/20"
                >
                  + Nueva estrategia
                </button>

                {loadingStrategies ? (
                  <p className="py-4 text-center text-xs text-zinc-500">Cargando...</p>
                ) : strategies.length === 0 ? (
                  <p className="py-6 text-center text-xs text-zinc-500">
                    Aún no tienes estrategias guardadas. Arma los nodos y pulsa Guardar.
                  </p>
                ) : (
                  <div className="divide-y divide-white/[0.07]">
                    {strategies.map((st) => {
                      const cfg = (st.config || {}) as unknown as Record<string, unknown>;
                      const isCurrent = editingId === st.id;
                      return (
                        <div key={st.id} className="py-2.5 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => loadStrategyToCanvas(st)}
                              className="min-w-0 flex-1 text-left"
                            >
                              <div
                                className={`truncate text-xs font-semibold ${
                                  isCurrent ? "text-gold" : "text-white hover:text-gold"
                                }`}
                              >
                                {st.name}
                              </div>
                              <div className="font-mono text-[10px] text-zinc-500">
                                {formatMarketPair(String(cfg.symbol || "BTCUSDT"))} ·{" "}
                                {String(cfg.interval || "15m")}
                              </div>
                            </button>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                role="switch"
                                aria-checked={st.isActive}
                                onClick={() => void onToggleStrategy(st)}
                                title={st.isActive ? "Pausar bot" : "Activar bot 24/7"}
                                className={`relative h-4 w-7 rounded-full transition-colors ${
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
                                className="text-xs text-zinc-600 hover:text-red-400"
                                title="Eliminar estrategia"
                              >
                                ×
                              </button>
                            </div>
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
    </form>
  );
}
