'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  createChart,
  CandlestickSeries,
  HistogramSeries,
  LineSeries,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
  type MouseEventParams,
} from 'lightweight-charts';
import { parseKlines } from '@/components/MarketChart';
import { toast } from '@/lib/toast';
import { BINANCE_WS_URLS, fetchMarketKlines } from '@/lib/binance';
import { MT_CANDLE_OPTIONS, MT_CHART_THEME, mtChartOptions } from '@/lib/chartTheme';
import {
  applyScriptIndicators,
  emptyIndicatorBag,
  extraPaneHeightFromResults,
  lastScriptReadouts,
  type ChartBar,
  type IndicatorSeriesBag,
} from '@/lib/chartIndicators';
import {
  extraScriptPaneHeight,
  loadIndicatorScripts,
  runIndicatorScriptsSandboxed,
  type IndicatorScript,
  type ScriptResult,
} from '@/lib/indicatorScript';
import { persistIndicatorScripts } from '@/lib/indicatorSync';
import { loadChartPrefs, saveChartPrefs, type ChartStyle } from '@/lib/chartPrefs';
import {
  DRAWING_COLORS,
  DrawingPrimitive,
  hitTestDrawing,
  loadChartDrawings,
  saveChartDrawings,
  type ChartDrawing,
  type DrawingPoint,
  type DrawingTool,
} from '@/lib/chartDrawings';

interface LiveChartProps {
  symbol: string;
  interval?: string;
  height?: number;
  scripts?: IndicatorScript[];
  onScriptsChange?: (next: IndicatorScript[]) => void;
  onInspectScript?: (scriptId: string) => void;
  onScriptResults?: (results: ScriptResult[]) => void;
  adminTools?: boolean;
  fill?: boolean;
}

export const CHART_INTERVALS = [
  { value: '1m', label: '1m' },
  { value: '5m', label: '5m' },
  { value: '15m', label: '15m' },
  { value: '1h', label: '1H' },
  { value: '4h', label: '4H' },
  { value: '1d', label: '1D' },
] as const;

const INTERVALS = CHART_INTERVALS;

const DRAW_TOOLS: { id: DrawingTool; label: string; hint: string }[] = [
  { id: 'cursor', label: 'Navegar', hint: 'Navegar, seleccionar y editar trazos (Esc)' },
  { id: 'hline', label: 'Nivel', hint: 'Línea horizontal (Soporte / Resistencia)' },
  { id: 'vline', label: 'Vertical', hint: 'Línea vertical (Sesión / Evento)' },
  { id: 'trend', label: 'Tendencia', hint: 'Línea de tendencia (2 puntos)' },
  { id: 'ray', label: 'Rayo', hint: 'Rayo extendido infinito (2 puntos)' },
  { id: 'channel', label: 'Canal', hint: 'Canal paralelo con línea media (2 puntos)' },
  { id: 'fib', label: 'Fib', hint: 'Retroceso de Fibonacci (2 puntos)' },
  { id: 'rect', label: 'Zona', hint: 'Rectángulo / Order Block / Liquidez' },
  { id: 'arrow', label: 'Flecha', hint: 'Flecha direccional para señalar rupturas' },
  { id: 'long', label: 'Long R:R', hint: 'Proyección Posición Larga (TP / SL / R:R)' },
  { id: 'short', label: 'Short R:R', hint: 'Proyección Posición Corta (TP / SL / R:R)' },
  { id: 'measure', label: 'Regla', hint: 'Medir distancia en precio, % y tiempo' },
  { id: 'text', label: 'Texto', hint: 'Anotación / etiqueta de texto (1 clic)' },
];

const ONE_CLICK_TOOLS = new Set<DrawingTool>(['hline', 'vline', 'text']);

const POLL_MS = 12000;
const HISTORY_LIMIT = 1000;
const VISIBLE_BARS = 180;

function priceFormatFor(price: number): { type: 'price'; precision: number; minMove: number } {
  if (!Number.isFinite(price) || price <= 0) return { type: 'price', precision: 2, minMove: 0.01 };
  if (price < 0.0001) return { type: 'price', precision: 8, minMove: 0.00000001 };
  if (price < 0.01) return { type: 'price', precision: 6, minMove: 0.000001 };
  if (price < 1) return { type: 'price', precision: 5, minMove: 0.00001 };
  if (price < 50) return { type: 'price', precision: 4, minMove: 0.0001 };
  return { type: 'price', precision: 2, minMove: 0.01 };
}

function toChartTime(ms: number): UTCTimestamp {
  const sec = ms > 1_000_000_000_000 ? Math.floor(ms / 1000) : ms;
  return sec as UTCTimestamp;
}

export default function LiveChart({
  symbol,
  interval: intervalProp = '15m',
  height = 480,
  fill = false,
  scripts: scriptsProp,
  onScriptsChange,
  onInspectScript,
  onScriptResults,
  adminTools = false,
}: LiveChartProps) {
  const [interval, setChartInterval] = useState(intervalProp);
  const [localScripts, setLocalScripts] = useState<IndicatorScript[]>([]);
  const scripts = scriptsProp || localScripts;

  useEffect(() => {
    if (intervalProp) setChartInterval(intervalProp);
  }, [intervalProp]);

  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const lineRef = useRef<ISeriesApi<'Line'> | null>(null);
  const volumeRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  const bagRef = useRef<IndicatorSeriesBag>(emptyIndicatorBag());
  const drawingRef = useRef<DrawingPrimitive | null>(null);
  const lastBarTimeRef = useRef<number | null>(null);
  const scriptsRef = useRef(scripts);
  scriptsRef.current = scripts;
  const fillRef = useRef(fill);
  fillRef.current = fill;
  const onResultsRef = useRef(onScriptResults);
  onResultsRef.current = onScriptResults;
  const symbolRef = useRef(symbol);
  symbolRef.current = symbol;

  const [loading, setLoading] = useState(true);
  const [live, setLive] = useState(false);
  const [ohlc, setOhlc] = useState({ open: 0, high: 0, low: 0, close: 0 });
  const [changePct, setChangePct] = useState(0);
  const [extra, setExtra] = useState(0);
  const [readouts, setReadouts] = useState<{ title: string; value: number; up?: boolean }[]>([]);
  const [errorIds, setErrorIds] = useState<Record<string, string>>({});
  const [drawTool, setDrawTool] = useState<DrawingTool>('cursor');
  const [drawColor, setDrawColor] = useState<string>(DRAWING_COLORS[0].value);
  const [colorMenuOpen, setColorMenuOpen] = useState(false);
  const [drawingsHidden, setDrawingsHidden] = useState(false);
  const [chartStyle, setChartStyle] = useState<ChartStyle>('candles');
  const [drawings, setDrawings] = useState<ChartDrawing[]>([]);
  const [selectedDrawingId, setSelectedDrawingId] = useState<string | null>(null);
  const [atHistoryStart, setAtHistoryStart] = useState(false);
  const dismissedRef = useRef(new Set<string>());
  const errorSigRef = useRef('');
  const paintGenRef = useRef(0);
  const paintDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const drawToolRef = useRef<DrawingTool>('cursor');
  const drawColorRef = useRef<string>(DRAWING_COLORS[0].value);
  const drawingsHiddenRef = useRef<boolean>(false);
  const pendingPointRef = useRef<DrawingPoint | null>(null);
  const drawingsRef = useRef<ChartDrawing[]>([]);
  const adminToolsRef = useRef(true);
  const chartStyleRef = useRef<ChartStyle>('candles');
  const selectedDrawingIdRef = useRef<string | null>(null);
  const intervalRef = useRef(interval);
  const loadOlderRef = useRef<() => Promise<void>>(async () => {});
  const loadingOlderRef = useRef(false);
  const noMoreHistoryRef = useRef(false);
  drawToolRef.current = drawTool;
  drawColorRef.current = drawColor;
  drawingsHiddenRef.current = drawingsHidden;
  drawingsRef.current = drawings;
  adminToolsRef.current = true;
  chartStyleRef.current = chartStyle;
  selectedDrawingIdRef.current = selectedDrawingId;
  intervalRef.current = interval;

  const candlesRef = useRef(new Map<number, ChartBar>());

  useEffect(() => {
    const prefs = loadChartPrefs();
    setChartInterval(prefs.interval);
    setChartStyle(prefs.chartStyle);
  }, []);

  useEffect(() => {
    if (scriptsProp) return;
    setLocalScripts(loadIndicatorScripts());
  }, [scriptsProp]);

  const runPaintIndicatorsNow = useCallback(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const gen = ++paintGenRef.current;
    const sorted = [...candlesRef.current.values()].sort((a, b) => a.time - b.time);
    const activeScripts = scriptsRef.current.filter((s) => s.enabled && !s.blocked);

    if (activeScripts.length === 0 || sorted.length === 0) {
      applyScriptIndicators(chart, sorted, [], bagRef.current, candleRef.current);
      setExtra(0);
      if (fillRef.current && containerRef.current) {
        chart.applyOptions({ height: Math.max(240, containerRef.current.clientHeight) });
      } else {
        chart.applyOptions({ height });
      }
      setReadouts([]);
      setErrorIds({});
      errorSigRef.current = '';
      onResultsRef.current?.([]);
      return;
    }

    void runIndicatorScriptsSandboxed(activeScripts, sorted).then((all) => {
      if (gen !== paintGenRef.current) return;
      const liveChart = chartRef.current;
      if (!liveChart) return;
      const drawn = all.filter((r) => {
        const script = scriptsRef.current.find((s) => s.id === r.id);
        return Boolean(script?.enabled) && !r.error;
      });
      applyScriptIndicators(liveChart, sorted, drawn, bagRef.current, candleRef.current);
      const paneExtra = extraPaneHeightFromResults(drawn);
      setExtra(paneExtra);
      if (fillRef.current && containerRef.current) {
        liveChart.applyOptions({ height: Math.max(240, containerRef.current.clientHeight) });
      } else {
        liveChart.applyOptions({ height: height + paneExtra });
      }
      setReadouts(lastScriptReadouts(drawn));
      const failed = all.filter((r) => r.error);
      const nextIds = Object.fromEntries(failed.map((r) => [r.id, r.error as string]));
      setErrorIds(nextIds);

      const failedIds = new Set(failed.map((r) => r.id));
      for (const key of [...dismissedRef.current]) {
        const id = key.slice(0, key.indexOf('::'));
        if (!failedIds.has(id)) dismissedRef.current.delete(key);
      }

      const sig = failed.map((r) => `${r.id}::${r.error}`).sort().join('|');
      if (sig !== errorSigRef.current) {
        errorSigRef.current = sig;
        for (const r of failed) {
          const key = `${r.id}::${r.error}`;
          if (dismissedRef.current.has(key)) continue;
          toast.error(r.error as string, r.title || 'Indicador');
        }
      }
      onResultsRef.current?.(all);
    });
  }, [height]);

  const paintIndicators = useCallback(() => {
    if (paintDebounceRef.current) clearTimeout(paintDebounceRef.current);
    paintDebounceRef.current = setTimeout(() => {
      paintDebounceRef.current = null;
      runPaintIndicatorsNow();
    }, 120);
  }, [runPaintIndicatorsNow]);

  useEffect(() => {
    return () => {
      if (paintDebounceRef.current) clearTimeout(paintDebounceRef.current);
    };
  }, []);

  const paintChart = useCallback(
    (fit = false) => {
      if (!candleRef.current || !volumeRef.current) return false;

      const sorted = [...candlesRef.current.values()].sort((a, b) => a.time - b.time);
      if (!sorted.length) return false;

      candleRef.current.setData(
        sorted.map((k) => ({
          time: toChartTime(k.time),
          open: k.open,
          high: k.high,
          low: k.low,
          close: k.close,
        }))
      );
      lineRef.current?.setData(
        sorted.map((k) => ({
          time: toChartTime(k.time),
          value: k.close,
        }))
      );
      volumeRef.current.setData(
        sorted.map((k) => ({
          time: toChartTime(k.time),
          value: k.volume,
          color: k.close >= k.open ? MT_CHART_THEME.volumeUp : MT_CHART_THEME.volumeDown,
        }))
      );

      const last = sorted[sorted.length - 1];
      const anchor = sorted[Math.max(0, sorted.length - VISIBLE_BARS)];
      const pf = priceFormatFor(last.close);
      candleRef.current.applyOptions({ priceFormat: pf });
      lineRef.current?.applyOptions({ priceFormat: pf });
      lastBarTimeRef.current = toChartTime(last.time) as number;
      setOhlc({ open: last.open, high: last.high, low: last.low, close: last.close });
      setChangePct(anchor.open ? ((last.close - anchor.open) / anchor.open) * 100 : 0);
      paintIndicators();
      if (fit) chartRef.current?.timeScale().fitContent();
      return true;
    },
    [paintIndicators]
  );

  const pruneCandlesCache = useCallback(() => {
    const MAX_BARS = 2500;
    const map = candlesRef.current;
    if (map.size <= MAX_BARS) return;
    const keys = [...map.keys()].sort((a, b) => a - b);
    const removeCount = map.size - MAX_BARS;
    for (let i = 0; i < removeCount; i++) {
      map.delete(keys[i]);
    }
  }, []);

  const ingestKlines = useCallback(
    (raw: number[][], fit: boolean) => {
      const parsed = parseKlines(raw);
      for (const k of parsed) {
        candlesRef.current.set(k.time, {
          time: k.time,
          open: k.open,
          high: k.high,
          low: k.low,
          close: k.close,
          volume: k.volume ?? 0,
        });
      }
      pruneCandlesCache();
      return paintChart(fit);
    },
    [paintChart, pruneCandlesCache]
  );

  const refreshLatest = useCallback(async () => {
    try {
      const raw = await fetchMarketKlines(symbol, interval, 3);
      if (!raw.length) return;
      const parsed = parseKlines(raw);
      for (const k of parsed) {
        candlesRef.current.set(k.time, {
          time: k.time,
          open: k.open,
          high: k.high,
          low: k.low,
          close: k.close,
          volume: k.volume ?? 0,
        });
      }
      pruneCandlesCache();
      paintChart(false);
      setLive(true);
    } catch {
      setLive(false);
    }
  }, [symbol, interval, paintChart, pruneCandlesCache]);

  useEffect(() => {
    if (!containerRef.current) return;
    const paneExtra = extraScriptPaneHeight(scriptsRef.current);
    const startH = fill
      ? Math.max(240, containerRef.current.clientHeight)
      : height + paneExtra;
    const chart = createChart(
      containerRef.current,
      mtChartOptions(containerRef.current.clientWidth, startH)
    );
    const candles = chart.addSeries(CandlestickSeries, {
      ...MT_CANDLE_OPTIONS,
      visible: chartStyleRef.current === 'candles',
    });
    const line = chart.addSeries(LineSeries, {
      color: '#14b8a6',
      lineWidth: 2,
      lastValueVisible: true,
      priceLineVisible: true,
      visible: chartStyleRef.current === 'line',
    });
    const volume = chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: 'volume',
    });
    chart.priceScale('volume').applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
      visible: false,
    });

    chartRef.current = chart;
    candleRef.current = candles;
    lineRef.current = line;
    volumeRef.current = volume;
    bagRef.current = emptyIndicatorBag();

    const drawingsLayer = new DrawingPrimitive();
    candles.attachPrimitive(drawingsLayer);
    drawingsLayer.setDrawings(drawingsRef.current, null, selectedDrawingIdRef.current);
    drawingRef.current = drawingsLayer;

    const onResize = () => {
      if (!containerRef.current) return;
      const next: { width: number; height?: number } = {
        width: containerRef.current.clientWidth,
      };
      if (fillRef.current) {
        next.height = Math.max(240, containerRef.current.clientHeight);
      }
      chart.applyOptions(next);
    };
    window.addEventListener('resize', onResize);
    const ro = fill ? new ResizeObserver(onResize) : null;
    if (ro && containerRef.current) ro.observe(containerRef.current);

    const persistDrawings = (next: ChartDrawing[], selectedId: string | null = null) => {
      drawingsRef.current = next;
      setDrawings(next);
      setSelectedDrawingId(selectedId);
      selectedDrawingIdRef.current = selectedId;
      saveChartDrawings(symbolRef.current, next);
      drawingsLayer.setDrawings(next, null, selectedId, drawingsHiddenRef.current);
    };

    const onClick = (param: MouseEventParams) => {
      const tool = drawToolRef.current;
      if (!param.point) return;

      if (tool === 'cursor') {
        if (drawingsHiddenRef.current) return;
        const hit = hitTestDrawing(chart, candles, drawingsRef.current, param.point.x, param.point.y);
        setSelectedDrawingId(hit?.id ?? null);
        selectedDrawingIdRef.current = hit?.id ?? null;
        drawingsLayer.setDrawings(drawingsRef.current, null, hit?.id ?? null, drawingsHiddenRef.current);
        return;
      }

      const price = candles.coordinateToPrice(param.point.y);
      const time = (param.time ?? lastBarTimeRef.current) as UTCTimestamp | null;
      if (price == null || time == null) return;
      const point: DrawingPoint = { time, price };

      if (drawingsHiddenRef.current) {
        drawingsHiddenRef.current = false;
        setDrawingsHidden(false);
      }

      if (tool === 'hline' || tool === 'vline') {
        const created: ChartDrawing = {
          id: `d_${Date.now()}`,
          type: tool,
          p1: point,
          color: drawColorRef.current,
        };
        persistDrawings([...drawingsRef.current, created], created.id);
        return;
      }

      if (tool === 'text') {
        const note = window.prompt('Texto de la anotación en la gráfica (ej. BOS, Liquidez, Entrada):', '');
        if (!note || !note.trim()) return;
        const created: ChartDrawing = {
          id: `d_${Date.now()}`,
          type: 'text',
          p1: point,
          color: drawColorRef.current,
          text: note.trim(),
        };
        persistDrawings([...drawingsRef.current, created], created.id);
        return;
      }

      if (!pendingPointRef.current) {
        pendingPointRef.current = point;
        return;
      }

      const created: ChartDrawing = {
        id: `d_${Date.now()}`,
        type: tool,
        p1: pendingPointRef.current,
        p2: point,
        color:
          tool === 'long'
            ? '#10b981'
            : tool === 'short'
              ? '#ef4444'
              : drawColorRef.current,
      };
      pendingPointRef.current = null;
      persistDrawings([...drawingsRef.current, created], created.id);
    };

    const onMove = (param: MouseEventParams) => {
      const tool = drawToolRef.current;
      const start = pendingPointRef.current;
      if (!start || tool === 'cursor' || ONE_CLICK_TOOLS.has(tool) || !param.point) {
        drawingsLayer.setDrawings(
          drawingsRef.current,
          null,
          selectedDrawingIdRef.current,
          drawingsHiddenRef.current
        );
        return;
      }
      const price = candles.coordinateToPrice(param.point.y);
      const time = (param.time ?? start.time) as UTCTimestamp | null;
      if (price == null || time == null) return;
      drawingsLayer.setDrawings(
        drawingsRef.current,
        {
          id: 'preview',
          type: tool,
          p1: start,
          p2: { time, price },
          color: drawColorRef.current,
        },
        selectedDrawingIdRef.current,
        drawingsHiddenRef.current
      );
    };

    const onVisibleRange = () => {
      const range = chart.timeScale().getVisibleLogicalRange();
      if (!range || range.from > 18) return;
      void loadOlderRef.current();
    };

    chart.subscribeClick(onClick);
    chart.subscribeCrosshairMove(onMove);
    chart.timeScale().subscribeVisibleLogicalRangeChange(onVisibleRange);

    return () => {
      window.removeEventListener('resize', onResize);
      ro?.disconnect();
      chart.unsubscribeClick(onClick);
      chart.unsubscribeCrosshairMove(onMove);
      chart.timeScale().unsubscribeVisibleLogicalRangeChange(onVisibleRange);
      chart.remove();
      chartRef.current = null;
      candleRef.current = null;
      lineRef.current = null;
      volumeRef.current = null;
      drawingRef.current = null;
      bagRef.current = emptyIndicatorBag();
    };
  }, [height, fill]);

  useEffect(() => {
    let cancelled = false;
    let ws: WebSocket | null = null;
    let wsConnected = false;
    let wsIdx = 0;
    let wsReconnectTimer: ReturnType<typeof setTimeout> | undefined;
    let indicatorThrottleTimer: ReturnType<typeof setTimeout> | undefined;
    let anchorOpen = 0;

    candlesRef.current.clear();
    lastBarTimeRef.current = null;
    noMoreHistoryRef.current = false;
    setAtHistoryStart(false);
    setLoading(true);
    setLive(false);

    // Restablecer auto-escala del eje Y al cambiar de símbolo o temporalidad
    chartRef.current?.priceScale('right').applyOptions({ autoScale: true });

    function oldestMs(): number | null {
      let min: number | null = null;
      for (const time of candlesRef.current.keys()) {
        if (min == null || time < min) min = time;
      }
      return min;
    }

    function showRecent() {
      const n = candlesRef.current.size;
      const sorted = [...candlesRef.current.values()].sort((a, b) => a.time - b.time);
      const anchor = sorted[Math.max(0, sorted.length - VISIBLE_BARS)];
      anchorOpen = anchor?.open || 0;
      chartRef.current?.priceScale('right').applyOptions({ autoScale: true });
      chartRef.current?.timeScale().setVisibleLogicalRange({
        from: Math.max(0, n - VISIBLE_BARS),
        to: n + 8,
      });
    }

    function applyRealtimeBar(bar: ChartBar, isFinal: boolean) {
      if (cancelled || !candleRef.current || !volumeRef.current) return;
      const chartTime = toChartTime(bar.time);
      const lastTime = lastBarTimeRef.current;

      // Esperar a que cargue el historial inicial y no emitir tiempos anteriores al último
      if (lastTime == null || (chartTime as number) < lastTime) return;

      candlesRef.current.set(bar.time, bar);
      lastBarTimeRef.current = chartTime as number;

      try {
        candleRef.current.update({
          time: chartTime,
          open: bar.open,
          high: bar.high,
          low: bar.low,
          close: bar.close,
        });
        lineRef.current?.update({
          time: chartTime,
          value: bar.close,
        });
        volumeRef.current.update({
          time: chartTime,
          value: bar.volume,
          color: bar.close >= bar.open ? MT_CHART_THEME.volumeUp : MT_CHART_THEME.volumeDown,
        });
      } catch {
        // Si Lightweight Charts detecta un desfase puntual, repintamos limpio
        paintChart(false);
      }

      setOhlc({ open: bar.open, high: bar.high, low: bar.low, close: bar.close });
      if (anchorOpen > 0) {
        setChangePct(((bar.close - anchorOpen) / anchorOpen) * 100);
      }
      setLive(true);

      if (isFinal) {
        if (indicatorThrottleTimer) {
          clearTimeout(indicatorThrottleTimer);
          indicatorThrottleTimer = undefined;
        }
        paintIndicators();
      } else if (!indicatorThrottleTimer) {
        indicatorThrottleTimer = setTimeout(() => {
          indicatorThrottleTimer = undefined;
          if (!cancelled) paintIndicators();
        }, 2500);
      }
    }

    function connectKlineWs() {
      if (cancelled) return;
      const upper = symbol.trim().toUpperCase();
      if (!upper.endsWith('USDT')) return;

      const base = BINANCE_WS_URLS[wsIdx % BINANCE_WS_URLS.length];
      const stream = `${upper.toLowerCase()}@kline_${interval}`;
      const socket = new WebSocket(`${base}?streams=${stream}`);
      ws = socket;

      socket.onopen = () => {
        if (cancelled) return;
        wsConnected = true;
        setLive(true);
      };

      socket.onmessage = (event) => {
        if (cancelled) return;
        try {
          const parsed = JSON.parse(event.data);
          const payload = parsed?.data ?? parsed;
          const k = payload?.k;
          if (!k || typeof k.t !== 'number') return;
          applyRealtimeBar(
            {
              time: k.t,
              open: parseFloat(k.o),
              high: parseFloat(k.h),
              low: parseFloat(k.l),
              close: parseFloat(k.c),
              volume: parseFloat(k.v) || 0,
            },
            Boolean(k.x)
          );
        } catch {
          /* ignore malformed WS frame */
        }
      };

      socket.onclose = () => {
        wsConnected = false;
        if (cancelled) return;
        wsIdx = (wsIdx + 1) % BINANCE_WS_URLS.length;
        wsReconnectTimer = setTimeout(connectKlineWs, 3000);
      };

      socket.onerror = () => {
        socket.close();
      };
    }

    async function loadHistory() {
      const raw = await fetchMarketKlines(symbol, interval, HISTORY_LIMIT);
      if (cancelled || !raw.length) return;
      ingestKlines(raw, false);
      showRecent();
      setLive(true);
      setLoading(false);
      connectKlineWs();
      if (raw.length < HISTORY_LIMIT) {
        noMoreHistoryRef.current = true;
        setAtHistoryStart(true);
        return;
      }

      for (let i = 0; i < 4; i++) {
        if (cancelled || noMoreHistoryRef.current) return;
        const oldest = oldestMs();
        if (oldest == null) return;
        const older = await fetchMarketKlines(symbol, interval, HISTORY_LIMIT, { endTime: oldest - 1 });
        if (cancelled) return;
        if (!older.length) {
          noMoreHistoryRef.current = true;
          setAtHistoryStart(true);
          return;
        }
        const prevLen = candlesRef.current.size;
        const range = chartRef.current?.timeScale().getVisibleLogicalRange();
        ingestKlines(older, false);
        const added = candlesRef.current.size - prevLen;
        if (range && added > 0) {
          chartRef.current?.timeScale().setVisibleLogicalRange({
            from: range.from + added,
            to: range.to + added,
          });
        }
        if (older.length < HISTORY_LIMIT || added === 0) {
          noMoreHistoryRef.current = true;
          setAtHistoryStart(true);
          return;
        }
      }
    }

    loadOlderRef.current = async () => {
      if (cancelled || loadingOlderRef.current || noMoreHistoryRef.current) return;
      const oldest = oldestMs();
      if (oldest == null) return;
      loadingOlderRef.current = true;
      try {
        const raw = await fetchMarketKlines(symbolRef.current, intervalRef.current, HISTORY_LIMIT, {
          endTime: oldest - 1,
        });
        if (cancelled) return;
        if (!raw.length) {
          noMoreHistoryRef.current = true;
          setAtHistoryStart(true);
          return;
        }
        const prevLen = candlesRef.current.size;
        const range = chartRef.current?.timeScale().getVisibleLogicalRange();
        ingestKlines(raw, false);
        const added = candlesRef.current.size - prevLen;
        if (range && added > 0) {
          chartRef.current?.timeScale().setVisibleLogicalRange({
            from: range.from + added,
            to: range.to + added,
          });
        }
        if (raw.length < HISTORY_LIMIT || added === 0) {
          noMoreHistoryRef.current = true;
          setAtHistoryStart(true);
        }
      } catch {
        /* keep what we have */
      } finally {
        loadingOlderRef.current = false;
      }
    };

    loadHistory()
      .catch(() => setLive(false))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    // Polling REST de respaldo únicamente si el WebSocket no está abierto
    const pollId = setInterval(() => {
      if (!cancelled && !wsConnected) void refreshLatest();
    }, POLL_MS);

    return () => {
      cancelled = true;
      clearInterval(pollId);
      if (wsReconnectTimer) clearTimeout(wsReconnectTimer);
      if (indicatorThrottleTimer) clearTimeout(indicatorThrottleTimer);
      ws?.close();
      ws = null;
      loadOlderRef.current = async () => {};
    };
  }, [symbol, interval, ingestKlines, refreshLatest, paintChart, paintIndicators]);

  useEffect(() => {
    pendingPointRef.current = null;
    setSelectedDrawingId(null);
    selectedDrawingIdRef.current = null;
    const loaded = loadChartDrawings(symbol);
    setDrawings(loaded);
    drawingsRef.current = loaded;
    drawingRef.current?.setDrawings(loaded, null, null);
  }, [symbol]);

  useEffect(() => {
    candleRef.current?.applyOptions({ visible: chartStyle === 'candles' });
    lineRef.current?.applyOptions({ visible: chartStyle === 'line' });
  }, [chartStyle]);

  useEffect(() => {
    paintIndicators();
  }, [scripts, paintIndicators]);

  useEffect(() => {
    chartRef.current?.applyOptions({
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: drawTool === 'cursor',
        horzTouchDrag: drawTool === 'cursor',
        vertTouchDrag: drawTool === 'cursor',
      },
    });
  }, [drawTool]);

  function persistScripts(next: IndicatorScript[]) {
    if (onScriptsChange) onScriptsChange(next);
    else {
      setLocalScripts(next);
      persistIndicatorScripts(next);
    }
  }

  function toggleScript(id: string) {
    persistScripts(
      scripts.map((s) => {
        if (s.id !== id) return s;
        if (s.blocked) return s;
        return { ...s, enabled: !s.enabled };
      })
    );
  }

  function deleteScript(id: string) {
    const target = scripts.find((s) => s.id === id);
    if (!target) return;
    if (fill) {
      // En /mercado, la × quita el indicador solo de esta gráfica sin borrarlo de la librería
      persistScripts(scripts.map((s) => (s.id === id ? { ...s, enabled: false } : s)));
      return;
    }
    if (!window.confirm(`¿Eliminar el indicador “${target.name}”?`)) return;
    persistScripts(scripts.filter((s) => s.id !== id));
  }

  function changeChartStyle(next: ChartStyle) {
    setChartStyle(next);
    saveChartPrefs({ chartStyle: next });
  }

  function changeInterval(next: string) {
    setChartInterval(next);
    saveChartPrefs({ interval: next });
  }

  function syncDrawings(next: ChartDrawing[], selectedId: string | null = null) {
    drawingsRef.current = next;
    setDrawings(next);
    setSelectedDrawingId(selectedId);
    selectedDrawingIdRef.current = selectedId;
    saveChartDrawings(symbol, next);
    drawingRef.current?.setDrawings(next, null, selectedId, drawingsHiddenRef.current);
  }

  function selectDrawTool(next: DrawingTool) {
    pendingPointRef.current = null;
    setColorMenuOpen(false);
    setSelectedDrawingId(null);
    selectedDrawingIdRef.current = null;
    setDrawTool(next);
    drawingRef.current?.setDrawings(drawingsRef.current, null, null, drawingsHiddenRef.current);
  }

  function selectDrawColor(color: string) {
    setDrawColor(color);
    drawColorRef.current = color;
    setColorMenuOpen(false);
    const selId = selectedDrawingIdRef.current;
    if (selId) {
      const updated = drawingsRef.current.map((d) =>
        d.id === selId ? { ...d, color } : d
      );
      syncDrawings(updated, selId);
    }
  }

  function toggleHideDrawings() {
    const next = !drawingsHiddenRef.current;
    drawingsHiddenRef.current = next;
    setDrawingsHidden(next);
    drawingRef.current?.setDrawings(drawingsRef.current, null, selectedDrawingIdRef.current, next);
  }

  function undoLastDrawing() {
    if (drawingsRef.current.length === 0) return;
    pendingPointRef.current = null;
    syncDrawings(drawingsRef.current.slice(0, -1), null);
  }

  function deleteSelectedDrawing() {
    const id = selectedDrawingIdRef.current;
    if (!id) return;
    syncDrawings(drawingsRef.current.filter((d) => d.id !== id), null);
  }

  function clearDrawings() {
    pendingPointRef.current = null;
    if (selectedDrawingIdRef.current) {
      deleteSelectedDrawing();
      return;
    }
    if (drawingsRef.current.length === 0) return;
    if (!window.confirm('¿Borrar todas las marcas de esta gráfica?')) return;
    syncDrawings([], null);
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement | null)?.isContentEditable) return;
      if (e.key === 'Escape') {
        setColorMenuOpen(false);
        setSelectedDrawingId(null);
        selectedDrawingIdRef.current = null;
        selectDrawTool('cursor');
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (drawingsRef.current.length === 0) return;
        e.preventDefault();
        undoLastDrawing();
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (!selectedDrawingIdRef.current) return;
        e.preventDefault();
        deleteSelectedDrawing();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const isUp = changePct >= 0;
  const priceDecimals = ohlc.close >= 1000 ? 2 : ohlc.close >= 1 ? 4 : 6;

  const visibleChipScripts = fill ? scripts.filter((s) => s.enabled) : scripts;
  const scriptChips = visibleChipScripts.map((script) => {
    const failed = Boolean(errorIds[script.id]);
    const onChart = script.enabled && !failed;
    return (
      <span
        key={script.id}
        className={`inline-flex items-center rounded-full border text-[10px] font-bold ${
          failed
            ? "border-red-500/40 bg-red-500/15 text-red-300"
            : onChart
              ? "border-gold/40 bg-gold/15 text-gold"
              : "border-zinc-800 bg-zinc-900 text-zinc-500"
        }`}
      >
        <button
          type="button"
          onClick={() => (fill && onInspectScript ? onInspectScript(script.id) : toggleScript(script.id))}
          title={fill && onInspectScript ? "Ver código fuente del indicador" : "Activar / desactivar indicador"}
          className="px-2 py-0.5"
        >
          {script.name}
        </button>
        <button
          type="button"
          title={fill ? "Quitar de esta gráfica" : "Quitar de la lista"}
          onClick={() => deleteScript(script.id)}
          className="border-l border-current/20 px-1.5 py-0.5 text-zinc-500 hover:text-red-400"
        >
          ×
        </button>
      </span>
    );
  });

  const tools = (
    <>
      <IconBtn title="Velas" active={chartStyle === 'candles'} onClick={() => changeChartStyle('candles')}>
        <CandleIcon />
      </IconBtn>
      <IconBtn title="Tendencia (línea)" active={chartStyle === 'line'} onClick={() => changeChartStyle('line')}>
        <LineChartIcon />
      </IconBtn>
      <span className={fill ? "my-1 h-px w-6 bg-zinc-800 shrink-0" : "mx-0.5 h-5 w-px bg-zinc-800 shrink-0"} />
      {DRAW_TOOLS.map((tool) => (
        <IconBtn
          key={tool.id}
          title={`${tool.label} — ${tool.hint}`}
          active={drawTool === tool.id}
          onClick={() => selectDrawTool(tool.id)}
        >
          <ToolGlyph id={tool.id} />
        </IconBtn>
      ))}
      <span className={fill ? "my-1 h-px w-6 bg-zinc-800 shrink-0" : "mx-0.5 h-5 w-px bg-zinc-800 shrink-0"} />
      <div className="relative">
        <button
          type="button"
          title="Color del trazo (o del dibujo seleccionado)"
          onClick={() => setColorMenuOpen((v) => !v)}
          className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-400 transition hover:bg-white/[0.06]"
        >
          <span
            className="h-3.5 w-3.5 rounded-full border border-white/30 shadow-sm"
            style={{ backgroundColor: drawColor }}
          />
        </button>
        {colorMenuOpen && (
          <div
            className={`absolute z-40 flex gap-1.5 rounded-xl border border-white/12 bg-[#0a0c12]/95 p-2 shadow-2xl backdrop-blur-xl ${
              fill ? "left-11 top-0" : "left-0 top-10"
            }`}
          >
            {DRAWING_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                title={c.label}
                onClick={() => selectDrawColor(c.value)}
                className={`h-5 w-5 rounded-full border transition hover:scale-110 ${
                  drawColor === c.value ? "border-white scale-110" : "border-white/20"
                }`}
                style={{ backgroundColor: c.value }}
              />
            ))}
          </div>
        )}
      </div>
      <IconBtn title="Deshacer último trazo (Ctrl+Z)" onClick={undoLastDrawing}>
        <UndoIcon />
      </IconBtn>
      <IconBtn
        title={drawingsHidden ? "Mostrar trazos guardados" : "Ocultar trazos temporalmente"}
        active={drawingsHidden}
        onClick={toggleHideDrawings}
      >
        <EyeToggleIcon hidden={drawingsHidden} />
      </IconBtn>
      <IconBtn title="Borrar dibujo elegido (o todos)" onClick={clearDrawings}>
        <TrashIcon />
      </IconBtn>
    </>
  );

  const chartPane = (
      <div className={`relative ${fill ? "min-h-0 flex-1" : ""}`}>
        {loading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#0d0d0d]/80 text-sm text-zinc-500">
            Cargando velas...
          </div>
        )}
        {!fill && (
        <div className="pointer-events-none absolute inset-x-2 top-2 z-20 flex items-start justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-1 rounded-xl border border-zinc-800/80 bg-zinc-950/85 p-1 shadow-lg backdrop-blur-md">
            {tools}
          </div>
          <div className="pointer-events-auto flex gap-0.5 rounded-xl border border-zinc-800/80 bg-zinc-950/85 p-1 shadow-lg backdrop-blur-md">
            {INTERVALS.map((tf) => (
              <button
                key={tf.value}
                type="button"
                onClick={() => changeInterval(tf.value)}
                className={`rounded-md px-2 py-1 text-[10px] font-bold tracking-wide ${
                  interval === tf.value ? 'bg-gold text-black' : 'text-zinc-400 hover:bg-zinc-800 hover:text-white'
                }`}
              >
                {tf.label}
              </button>
            ))}
          </div>
        </div>
        )}
        {fill && scriptChips.length > 0 && (
          <div className="pointer-events-auto absolute right-[76px] top-2 z-20 flex max-w-[56%] flex-wrap justify-end gap-1">
            {scriptChips}
          </div>
        )}
        <div className={`pointer-events-none absolute z-20 font-mono text-[11px] text-zinc-500 ${fill ? "left-3 top-2" : "left-3 top-14"}`}>
          <span>
            O <span className="text-zinc-300">{ohlc.open > 0 ? ohlc.open.toFixed(priceDecimals) : '—'}</span>
          </span>
          <span className="ml-2">
            H <span className="text-gold">{ohlc.high > 0 ? ohlc.high.toFixed(priceDecimals) : '—'}</span>
          </span>
          <span className="ml-2">
            L <span className="text-zinc-500">{ohlc.low > 0 ? ohlc.low.toFixed(priceDecimals) : '—'}</span>
          </span>
          <span className="ml-2">
            C <span className="text-zinc-300">{ohlc.close > 0 ? ohlc.close.toFixed(priceDecimals) : '—'}</span>
          </span>
          {readouts.map((item) => (
            <span key={item.title} className="ml-2">
              {item.title}{' '}
              <span
                className={
                  item.up === true ? 'text-gold' : item.up === false ? 'text-zinc-500' : 'text-gold'
                }
              >
                {Math.abs(item.value) >= 1000 ? item.value.toFixed(2) : item.value.toFixed(4)}
              </span>
            </span>
          ))}
        </div>
        {drawTool !== 'cursor' && (
          <div className="pointer-events-none absolute bottom-3 left-1/2 z-20 -translate-x-1/2 rounded-lg border border-gold/30 bg-zinc-950/90 px-3 py-1 text-[10px] font-semibold text-gold">
            {DRAW_TOOLS.find((t) => t.id === drawTool)?.label} activa · Esc para navegar · Guardado automático
          </div>
        )}
        {drawTool === 'cursor' && selectedDrawingId && (
          <div className="pointer-events-none absolute bottom-3 left-1/2 z-20 -translate-x-1/2 rounded-lg border border-zinc-700 bg-zinc-950/90 px-3 py-1 text-[10px] font-semibold text-zinc-300">
            Trazo seleccionado · Cambia color o presiona Supr para borrar
          </div>
        )}
        {atHistoryStart && (
          <div className="pointer-events-none absolute bottom-3 right-3 z-20 rounded-lg border border-zinc-800 bg-zinc-950/80 px-2 py-1 text-[10px] text-zinc-500">
            Inicio del historial en este timeframe
          </div>
        )}
        <div ref={containerRef} className={fill ? "h-full w-full" : undefined} style={fill ? undefined : { height: height + extra }} />
      </div>
  );

  return (
    <div className={`overflow-hidden bg-[#0d0d0d] ${fill ? "flex h-full min-h-0" : "rounded-2xl border border-zinc-800/80 shadow-[0_0_40px_rgba(20,184,166,0.04)]"}`}>
      {fill && (
        <aside className="flex w-11 shrink-0 flex-col items-center gap-1 overflow-y-auto scrollbar-none border-r border-zinc-800 bg-[#0a0a0a] py-2">
          {tools}
        </aside>
      )}
      <div className={fill ? "flex min-h-0 min-w-0 flex-1 flex-col" : undefined}>
        {!fill && (
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 bg-zinc-950/80 px-4 py-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="text-sm font-semibold tracking-wide text-white">{symbol}</span>
          <span className="flex items-center gap-1.5 text-[11px] text-zinc-500">
            <span className={`inline-block h-1.5 w-1.5 rounded-full ${live ? 'bg-gold' : 'bg-zinc-600'}`} />
            {live ? 'Live' : 'Sin datos'}
          </span>
          {scriptChips}
        </div>

        <div className="flex flex-wrap items-baseline gap-4">
          <span className="font-mono text-xl font-bold text-white">
            {ohlc.close > 0
              ? ohlc.close.toLocaleString(undefined, {
                  minimumFractionDigits: priceDecimals,
                  maximumFractionDigits: priceDecimals,
                })
              : '—'}
          </span>
          <span className={`font-mono text-sm font-medium ${isUp ? 'text-gold' : 'text-zinc-500'}`}>
            {ohlc.close > 0 ? `${isUp ? '+' : ''}${changePct.toFixed(2)}%` : ''}
          </span>
        </div>
      </div>
        )}
        {chartPane}
      </div>
    </div>
  );
}

function IconBtn({
  title,
  active,
  onClick,
  children,
}: {
  title: string;
  active?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={`flex h-8 w-8 items-center justify-center rounded-md transition ${
        active
          ? "bg-gold text-black shadow-[0_0_0_1px_rgba(20,184,166,0.35)]"
          : "text-zinc-400 hover:bg-white/[0.06] hover:text-white"
      }`}
    >
      {children}
    </button>
  );
}

function ToolGlyph({ id }: { id: DrawingTool }) {
  if (id === 'cursor') return <CursorIcon />;
  if (id === 'hline') return <HLineIcon />;
  if (id === 'vline') return <VLineIcon />;
  if (id === 'trend') return <TrendLineIcon />;
  if (id === 'ray') return <RayIcon />;
  if (id === 'channel') return <ChannelIcon />;
  if (id === 'fib') return <FibIcon />;
  if (id === 'rect') return <RectIcon />;
  if (id === 'arrow') return <ArrowDrawIcon />;
  if (id === 'long') return <LongPosIcon />;
  if (id === 'short') return <ShortPosIcon />;
  if (id === 'measure') return <MeasureIcon />;
  return <TextToolIcon />;
}

function VLineIcon() {
  return (
    <svg className="h-[15px] w-[15px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path strokeLinecap="round" d="M12 3v18" />
      <circle cx="12" cy="12" r="2" fill="currentColor" stroke="none" />
    </svg>
  );
}

function RayIcon() {
  return (
    <svg className="h-[15px] w-[15px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path strokeLinecap="round" d="M4 18 20 6" />
      <circle cx="4" cy="18" r="1.8" fill="currentColor" stroke="none" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M15 6h5v5" />
    </svg>
  );
}

function ChannelIcon() {
  return (
    <svg className="h-[15px] w-[15px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path strokeLinecap="round" d="M3 14 17 5" />
      <path strokeLinecap="round" d="M7 19 21 10" />
      <path strokeLinecap="round" strokeDasharray="2 2.5" d="M5 16.5 19 7.5" />
    </svg>
  );
}

function ArrowDrawIcon() {
  return (
    <svg className="h-[15px] w-[15px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path strokeLinecap="round" d="M5 19 19 5" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M11 5h8v8" />
    </svg>
  );
}

function LongPosIcon() {
  return (
    <svg className="h-[15px] w-[15px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
      <rect x="4" y="4" width="16" height="9" rx="1" fill="#10b981" fillOpacity="0.25" stroke="#10b981" />
      <rect x="4" y="13" width="16" height="6" rx="1" fill="#ef4444" fillOpacity="0.25" stroke="#ef4444" />
      <path strokeLinecap="round" stroke="currentColor" d="M3 13h18" />
    </svg>
  );
}

function ShortPosIcon() {
  return (
    <svg className="h-[15px] w-[15px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
      <rect x="4" y="5" width="16" height="6" rx="1" fill="#ef4444" fillOpacity="0.25" stroke="#ef4444" />
      <rect x="4" y="11" width="16" height="9" rx="1" fill="#10b981" fillOpacity="0.25" stroke="#10b981" />
      <path strokeLinecap="round" stroke="currentColor" d="M3 11h18" />
    </svg>
  );
}

function MeasureIcon() {
  return (
    <svg className="h-[15px] w-[15px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 16 16 3l5 5L8 21 3 16Z" />
      <path strokeLinecap="round" d="M10 9l2 2M13 6l2 2M7 12l2 2" />
    </svg>
  );
}

function TextToolIcon() {
  return (
    <svg className="h-[15px] w-[15px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
      <path strokeLinecap="round" d="M5 6h14M12 6v13M8.5 19h7" />
    </svg>
  );
}

function UndoIcon() {
  return (
    <svg className="h-[15px] w-[15px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 14 4 9l5-5" />
      <path strokeLinecap="round" d="M4 9h10a6 6 0 1 1 0 12h-2" />
    </svg>
  );
}

function EyeToggleIcon({ hidden }: { hidden: boolean }) {
  if (hidden) {
    return (
      <svg className="h-[15px] w-[15px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
        <path strokeLinecap="round" strokeLinejoin="round" d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
        <line x1="2" y1="2" x2="22" y2="22" />
      </svg>
    );
  }
  return (
    <svg className="h-[15px] w-[15px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
      <path strokeLinecap="round" strokeLinejoin="round" d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function CursorIcon() {
  return (
    <svg className="h-[15px] w-[15px]" viewBox="0 0 24 24" fill="currentColor">
      <path d="M5.5 3.2 18.8 12.1a.7.7 0 0 1-.3 1.3l-5.2.2-2.5 6.4a.7.7 0 0 1-1.3-.1L5.5 3.2Z" />
    </svg>
  );
}

function HLineIcon() {
  return (
    <svg className="h-[15px] w-[15px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path strokeLinecap="round" d="M3 12h18" />
      <path strokeLinecap="round" d="M7 8v8M17 8v8" />
    </svg>
  );
}

function TrendLineIcon() {
  return (
    <svg className="h-[15px] w-[15px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path strokeLinecap="round" d="M4 18 20 6" />
      <circle cx="4" cy="18" r="1.6" fill="currentColor" stroke="none" />
      <circle cx="20" cy="6" r="1.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

function FibIcon() {
  return (
    <svg className="h-[15px] w-[15px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
      <path strokeLinecap="round" d="M4 5h16M4 10h16M4 14h11M4 19h7" />
    </svg>
  );
}

function RectIcon() {
  return (
    <svg className="h-[15px] w-[15px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <rect x="4.5" y="6.5" width="15" height="11" rx="1.2" />
    </svg>
  );
}

function CandleIcon() {
  return (
    <svg className="h-[15px] w-[15px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
      <path strokeLinecap="round" d="M8 3v18M16 5v14" />
      <rect x="5.5" y="7" width="5" height="9" rx="0.6" fill="currentColor" stroke="none" />
      <rect x="13.5" y="9" width="5" height="7" rx="0.6" fill="currentColor" fillOpacity="0.35" stroke="currentColor" />
    </svg>
  );
}

function LineChartIcon() {
  return (
    <svg className="h-[15px] w-[15px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5 8.5 11l4 3.5L21 6.5" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg className="h-[15px] w-[15px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
      <path strokeLinecap="round" strokeLinejoin="round" d="M5 7h14M9.5 7V5.5h5V7M8 7l.8 12h6.4L16 7" />
      <path strokeLinecap="round" d="M10.5 11v5M13.5 11v5" />
    </svg>
  );
}
