import type {
  IChartApi,
  ISeriesApi,
  ISeriesPrimitive,
  SeriesAttachedParameter,
  Time,
  UTCTimestamp,
} from "lightweight-charts";

export type DrawingTool =
  | "cursor"
  | "hline"
  | "vline"
  | "trend"
  | "ray"
  | "channel"
  | "fib"
  | "rect"
  | "arrow"
  | "long"
  | "short"
  | "measure"
  | "text";

export type DrawingType = Exclude<DrawingTool, "cursor">;

export type DrawingPoint = { time: UTCTimestamp; price: number };

export type ChartDrawing = {
  id: string;
  type: DrawingType;
  p1: DrawingPoint;
  p2?: DrawingPoint;
  color: string;
  text?: string;
};

export const DRAWING_COLORS = [
  { id: "turquoise", label: "Turquesa", value: "#14b8a6" },
  { id: "emerald", label: "Verde", value: "#10b981" },
  { id: "red", label: "Rojo", value: "#ef4444" },
  { id: "sky", label: "Azul", value: "#38bdf8" },
  { id: "violet", label: "Violeta", value: "#a855f7" },
  { id: "white", label: "Blanco", value: "#e4e4e7" },
] as const;

type BitmapTarget = {
  useBitmapCoordinateSpace: (fn: (scope: {
    context: CanvasRenderingContext2D;
    horizontalPixelRatio: number;
    verticalPixelRatio: number;
    mediaSize: { width: number; height: number };
  }) => void) => void;
};

const STORAGE_KEY = "orion_chart_drawings_v1";

const FIB_LEVELS = [
  { level: 0, color: "#71717a" },
  { level: 0.236, color: "#a1a1aa" },
  { level: 0.382, color: "#14b8a6" },
  { level: 0.5, color: "#2dd4bf" },
  { level: 0.618, color: "#06b6d4" },
  { level: 0.786, color: "#a1a1aa" },
  { level: 1, color: "#71717a" },
];

function hexToRgba(color: string, alpha: number): string {
  const hex = color.replace("#", "");
  if (hex.length !== 6) return color;
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function fmtPrice(price: number): string {
  if (!Number.isFinite(price)) return "—";
  if (Math.abs(price) >= 1000) return price.toFixed(2);
  if (Math.abs(price) >= 1) return price.toFixed(4);
  return price.toFixed(6);
}

function fmtDuration(seconds: number): string {
  const abs = Math.abs(Math.round(seconds));
  if (abs < 3600) return `${Math.max(1, Math.round(abs / 60))}m`;
  if (abs < 86400) return `${(abs / 3600).toFixed(1)}h`;
  return `${(abs / 86400).toFixed(1)}d`;
}

function drawAnchor(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  xr: number,
  color: string
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, 4 * xr, 0, Math.PI * 2);
  ctx.fillStyle = "#0a0a0c";
  ctx.fill();
  ctx.lineWidth = 1.6 * xr;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.restore();
}

function drawPillLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  xr: number,
  yr: number,
  bg: string,
  fg: string,
  border?: string
) {
  ctx.save();
  const padX = 6 * xr;
  const padY = 3 * yr;
  const metrics = ctx.measureText(text);
  const w = metrics.width + padX * 2;
  const h = 14 * yr + padY * 2;
  const r = 4 * xr;

  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = bg;
  ctx.fill();
  if (border) {
    ctx.strokeStyle = border;
    ctx.lineWidth = Math.max(1, xr);
    ctx.stroke();
  }
  ctx.fillStyle = fg;
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + padX, y + h / 2);
  ctx.restore();
}

export function loadChartDrawings(symbol: string): ChartDrawing[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Record<string, ChartDrawing[]>;
    return Array.isArray(parsed[symbol]) ? parsed[symbol] : [];
  } catch {
    return [];
  }
}

export function saveChartDrawings(symbol: string, drawings: ChartDrawing[]): void {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, ChartDrawing[]>) : {};
    parsed[symbol] = drawings;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
  } catch {
    /* ignore */
  }
}

class DrawingRenderer {
  constructor(
    private readonly _items: ChartDrawing[],
    private readonly _preview: ChartDrawing | null,
    private readonly _chart: IChartApi | null,
    private readonly _series: ISeriesApi<"Candlestick"> | null,
    private readonly _selectedId: string | null,
    private readonly _hidden: boolean
  ) {}

  draw(target: BitmapTarget): void {
    const chart = this._chart;
    const series = this._series;
    if (!chart || !series || this._hidden) return;
    const timeScale = chart.timeScale();
    const all = this._preview ? [...this._items, this._preview] : this._items;

    target.useBitmapCoordinateSpace((scope) => {
      const ctx = scope.context;
      const xr = scope.horizontalPixelRatio;
      const yr = scope.verticalPixelRatio;
      const width = scope.mediaSize.width * xr;
      const height = scope.mediaSize.height * yr;
      ctx.save();
      ctx.font = `600 ${Math.round(10 * yr)}px Segoe UI, system-ui, sans-serif`;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";

      for (const item of all) {
        const selected = item.id === this._selectedId && item.id !== "preview";
        const y1 = series.priceToCoordinate(item.p1.price);

        // 1. Línea horizontal (Soporte / Resistencia)
        if (item.type === "hline") {
          if (y1 == null) continue;
          const py1 = Math.round(y1 * yr);
          ctx.strokeStyle = item.color;
          ctx.lineWidth = Math.max(1, (selected ? 2.5 : 1.5) * yr);
          ctx.setLineDash([6 * xr, 4 * xr]);
          ctx.beginPath();
          ctx.moveTo(0, py1);
          ctx.lineTo(width, py1);
          ctx.stroke();
          ctx.setLineDash([]);
          drawPillLabel(
            ctx,
            `NIVEL ${fmtPrice(item.p1.price)}`,
            8 * xr,
            py1 - 22 * yr,
            xr,
            yr,
            "rgba(10,12,18,0.88)",
            item.color,
            hexToRgba(item.color, 0.45)
          );
          continue;
        }

        // 2. Línea vertical (Sesión / Evento)
        if (item.type === "vline") {
          const x1 = timeScale.timeToCoordinate(item.p1.time as Time);
          if (x1 == null) continue;
          const px1 = Math.round(x1 * xr);
          ctx.strokeStyle = item.color;
          ctx.lineWidth = Math.max(1, (selected ? 2.5 : 1.5) * xr);
          ctx.setLineDash([5 * yr, 4 * yr]);
          ctx.beginPath();
          ctx.moveTo(px1, 0);
          ctx.lineTo(px1, height);
          ctx.stroke();
          ctx.setLineDash([]);
          const dt = new Date(Number(item.p1.time) * 1000);
          const lbl = dt.toLocaleString("es", {
            month: "short",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
          });
          drawPillLabel(
            ctx,
            lbl,
            px1 + 6 * xr,
            10 * yr,
            xr,
            yr,
            "rgba(10,12,18,0.88)",
            item.color,
            hexToRgba(item.color, 0.45)
          );
          continue;
        }

        // 3. Texto / Anotación libre
        if (item.type === "text") {
          const x1 = timeScale.timeToCoordinate(item.p1.time as Time);
          if (x1 == null || y1 == null) continue;
          const px1 = Math.round(x1 * xr);
          const py1 = Math.round(y1 * yr);
          const label = item.text?.trim() || "Nota";
          drawPillLabel(
            ctx,
            label,
            px1,
            py1 - 12 * yr,
            xr,
            yr,
            selected ? hexToRgba(item.color, 0.24) : "rgba(10,12,18,0.92)",
            item.color,
            selected ? item.color : hexToRgba(item.color, 0.5)
          );
          if (selected) drawAnchor(ctx, px1, py1, xr, item.color);
          continue;
        }

        // Herramientas de 2 puntos
        if (!item.p2 || y1 == null) continue;
        const x1 = timeScale.timeToCoordinate(item.p1.time as Time);
        const x2 = timeScale.timeToCoordinate(item.p2.time as Time);
        const y2 = series.priceToCoordinate(item.p2.price);
        if (x1 == null || x2 == null || y2 == null) continue;

        const px1 = Math.round(x1 * xr);
        const py1 = Math.round(y1 * yr);
        const px2 = Math.round(x2 * xr);
        const py2 = Math.round(y2 * yr);

        // 4. Línea de tendencia
        if (item.type === "trend") {
          ctx.strokeStyle = item.color;
          ctx.lineWidth = Math.max(1, (selected ? 3 : 2) * yr);
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.moveTo(px1, py1);
          ctx.lineTo(px2, py2);
          ctx.stroke();
          if (selected || item.id === "preview") {
            drawAnchor(ctx, px1, py1, xr, item.color);
            drawAnchor(ctx, px2, py2, xr, item.color);
          }
          continue;
        }

        // 5. Rayo extendido (se proyecta infinito en dirección p1 -> p2)
        if (item.type === "ray") {
          const dx = px2 - px1;
          const dy = py2 - py1;
          let ex = px2;
          let ey = py2;
          if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
            const scale = (Math.max(width, height) * 2) / Math.hypot(dx, dy);
            ex = px1 + dx * scale;
            ey = py1 + dy * scale;
          }
          ctx.strokeStyle = item.color;
          ctx.lineWidth = Math.max(1, (selected ? 3 : 2) * yr);
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.moveTo(px1, py1);
          ctx.lineTo(ex, ey);
          ctx.stroke();
          drawAnchor(ctx, px1, py1, xr, item.color);
          if (selected || item.id === "preview") drawAnchor(ctx, px2, py2, xr, item.color);
          continue;
        }

        // 6. Flecha direccional
        if (item.type === "arrow") {
          ctx.strokeStyle = item.color;
          ctx.fillStyle = item.color;
          ctx.lineWidth = Math.max(1, (selected ? 3 : 2) * yr);
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.moveTo(px1, py1);
          ctx.lineTo(px2, py2);
          ctx.stroke();

          const angle = Math.atan2(py2 - py1, px2 - px1);
          const headLen = 12 * xr;
          ctx.beginPath();
          ctx.moveTo(px2, py2);
          ctx.lineTo(
            px2 - headLen * Math.cos(angle - Math.PI / 6),
            py2 - headLen * Math.sin(angle - Math.PI / 6)
          );
          ctx.lineTo(
            px2 - headLen * Math.cos(angle + Math.PI / 6),
            py2 - headLen * Math.sin(angle + Math.PI / 6)
          );
          ctx.closePath();
          ctx.fill();
          if (selected) drawAnchor(ctx, px1, py1, xr, item.color);
          continue;
        }

        // 7. Canal paralelo (banda superior + inferior + media punteada)
        if (item.type === "channel") {
          const channelOffset = Math.max(24 * yr, Math.abs(py2 - py1) * 0.45);
          const half = channelOffset / 2;
          ctx.fillStyle = hexToRgba(item.color, selected ? 0.18 : 0.1);
          ctx.beginPath();
          ctx.moveTo(px1, py1 - half);
          ctx.lineTo(px2, py2 - half);
          ctx.lineTo(px2, py2 + half);
          ctx.lineTo(px1, py1 + half);
          ctx.closePath();
          ctx.fill();

          ctx.strokeStyle = item.color;
          ctx.lineWidth = Math.max(1, (selected ? 2.4 : 1.6) * yr);
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.moveTo(px1, py1 - half);
          ctx.lineTo(px2, py2 - half);
          ctx.moveTo(px1, py1 + half);
          ctx.lineTo(px2, py2 + half);
          ctx.stroke();

          ctx.setLineDash([4 * xr, 4 * xr]);
          ctx.strokeStyle = hexToRgba(item.color, 0.7);
          ctx.beginPath();
          ctx.moveTo(px1, py1);
          ctx.lineTo(px2, py2);
          ctx.stroke();
          ctx.setLineDash([]);
          if (selected || item.id === "preview") {
            drawAnchor(ctx, px1, py1, xr, item.color);
            drawAnchor(ctx, px2, py2, xr, item.color);
          }
          continue;
        }

        // 8. Zona rectangular (Order Block / Liquidez)
        if (item.type === "rect") {
          const left = Math.min(px1, px2);
          const top = Math.min(py1, py2);
          const w = Math.max(2, Math.abs(px2 - px1));
          const h = Math.max(2, Math.abs(py2 - py1));
          ctx.fillStyle = hexToRgba(item.color, selected ? 0.24 : 0.13);
          ctx.strokeStyle = item.color;
          ctx.lineWidth = Math.max(1, (selected ? 2.2 : 1.2) * yr);
          ctx.fillRect(left, top, w, h);
          ctx.strokeRect(left + 0.5, top + 0.5, w, h);
          if (selected) {
            drawAnchor(ctx, px1, py1, xr, item.color);
            drawAnchor(ctx, px2, py2, xr, item.color);
          }
          continue;
        }

        // 9. Retroceso Fibonacci
        if (item.type === "fib") {
          const topPrice = Math.max(item.p1.price, item.p2.price);
          const botPrice = Math.min(item.p1.price, item.p2.price);
          const range = topPrice - botPrice || 1;
          const left = Math.min(px1, px2);
          const right = Math.max(Math.max(px1, px2), left + 80 * xr);

          // Relleno sutil entre 0.382 y 0.618 (Golden Pocket)
          const y382 = series.priceToCoordinate(topPrice - range * 0.382);
          const y618 = series.priceToCoordinate(topPrice - range * 0.618);
          if (y382 != null && y618 != null) {
            ctx.fillStyle = "rgba(20,184,166, 0.08)";
            ctx.fillRect(
              left,
              Math.round(Math.min(y382, y618) * yr),
              right - left,
              Math.round(Math.abs(y618 - y382) * yr)
            );
          }

          for (const fib of FIB_LEVELS) {
            const price = topPrice - range * fib.level;
            const y = series.priceToCoordinate(price);
            if (y == null) continue;
            const py = Math.round(y * yr);
            ctx.strokeStyle = fib.color;
            ctx.lineWidth = Math.max(1, (selected ? 2 : 1) * yr);
            ctx.setLineDash(fib.level === 0.5 || fib.level === 0.618 ? [] : [4 * xr, 3 * xr]);
            ctx.beginPath();
            ctx.moveTo(left, py);
            ctx.lineTo(right, py);
            ctx.stroke();
            ctx.fillStyle = fib.color;
            ctx.fillText(
              `${(fib.level * 100).toFixed(1)}%  ${fmtPrice(price)}`,
              left + 4 * xr,
              py - 3 * yr
            );
          }
          ctx.setLineDash([]);
          continue;
        }

        // 10 & 11. Posición Larga (Long) y Corta (Short) estilo TradingView con R:R automático
        if (item.type === "long" || item.type === "short") {
          const isLong = item.type === "long";
          const entryPrice = item.p1.price;
          const targetPrice = item.p2.price;
          const reward = isLong
            ? Math.max(0.0000001, targetPrice - entryPrice)
            : Math.max(0.0000001, entryPrice - targetPrice);
          // Default 2:1 R:R (SL a la mitad de la distancia del objetivo)
          const risk = reward / 2;
          const slPrice = isLong ? entryPrice - risk : entryPrice + risk;
          const tpPrice = isLong ? entryPrice + reward : entryPrice - reward;

          const yEntry = series.priceToCoordinate(entryPrice);
          const yTp = series.priceToCoordinate(tpPrice);
          const ySl = series.priceToCoordinate(slPrice);
          if (yEntry == null || yTp == null || ySl == null) continue;

          const left = Math.min(px1, px2);
          const right = Math.max(Math.max(px1, px2), left + 90 * xr);
          const w = right - left;
          const pyEntry = Math.round(yEntry * yr);
          const pyTp = Math.round(yTp * yr);
          const pySl = Math.round(ySl * yr);

          // Caja TP (verde)
          ctx.fillStyle = "rgba(16, 185, 129, 0.16)";
          ctx.strokeStyle = "rgba(16, 185, 129, 0.7)";
          ctx.lineWidth = Math.max(1, (selected ? 2 : 1) * yr);
          ctx.fillRect(left, Math.min(pyEntry, pyTp), w, Math.abs(pyTp - pyEntry));
          ctx.strokeRect(left, Math.min(pyEntry, pyTp), w, Math.abs(pyTp - pyEntry));

          // Caja SL (roja)
          ctx.fillStyle = "rgba(239, 68, 68, 0.16)";
          ctx.strokeStyle = "rgba(239, 68, 68, 0.7)";
          ctx.fillRect(left, Math.min(pyEntry, pySl), w, Math.abs(pySl - pyEntry));
          ctx.strokeRect(left, Math.min(pyEntry, pySl), w, Math.abs(pySl - pyEntry));

          // Línea de entrada
          ctx.strokeStyle = "#f4f4f5";
          ctx.lineWidth = Math.max(1, 1.5 * yr);
          ctx.beginPath();
          ctx.moveTo(left, pyEntry);
          ctx.lineTo(right, pyEntry);
          ctx.stroke();

          const tpPct = entryPrice > 0 ? (reward / entryPrice) * 100 : 0;
          const slPct = entryPrice > 0 ? (risk / entryPrice) * 100 : 0;
          const rr = risk > 0 ? reward / risk : 2;

          drawPillLabel(
            ctx,
            `${isLong ? "LONG" : "SHORT"}  R:R ${rr.toFixed(2)}  TP +${tpPct.toFixed(2)}% / SL -${slPct.toFixed(2)}%`,
            left + 4 * xr,
            pyEntry - 9 * yr,
            xr,
            yr,
            "rgba(10,12,18,0.92)",
            "#f4f4f5",
            selected ? "#14b8a6" : "rgba(255,255,255,0.18)"
          );
          continue;
        }

        // 12. Regla de medición (Precio + % + Duración)
        if (item.type === "measure") {
          const left = Math.min(px1, px2);
          const top = Math.min(py1, py2);
          const w = Math.max(2, Math.abs(px2 - px1));
          const h = Math.max(2, Math.abs(py2 - py1));
          const diff = item.p2.price - item.p1.price;
          const pct = item.p1.price > 0 ? (diff / item.p1.price) * 100 : 0;
          const up = diff >= 0;
          const accent = up ? "#10b981" : "#ef4444";

          ctx.fillStyle = hexToRgba(accent, 0.14);
          ctx.strokeStyle = hexToRgba(accent, 0.8);
          ctx.lineWidth = Math.max(1, (selected ? 2 : 1.2) * yr);
          ctx.fillRect(left, top, w, h);
          ctx.strokeRect(left, top, w, h);

          // Cruz central de medición
          ctx.setLineDash([3 * xr, 3 * xr]);
          ctx.beginPath();
          ctx.moveTo(left, top + h / 2);
          ctx.lineTo(left + w, top + h / 2);
          ctx.moveTo(left + w / 2, top);
          ctx.lineTo(left + w / 2, top + h);
          ctx.stroke();
          ctx.setLineDash([]);

          const dur = fmtDuration(Number(item.p2.time) - Number(item.p1.time));
          const label = `${up ? "+" : ""}${fmtPrice(diff)} (${up ? "+" : ""}${pct.toFixed(2)}%) · ${dur}`;
          drawPillLabel(
            ctx,
            label,
            left,
            up ? top - 24 * yr : top + h + 6 * yr,
            xr,
            yr,
            "rgba(10,12,18,0.94)",
            accent,
            hexToRgba(accent, 0.55)
          );
          continue;
        }
      }
      ctx.restore();
    });
  }
}

class DrawingPaneView {
  constructor(private readonly _renderer: DrawingRenderer) {}
  zOrder() {
    return "top" as const;
  }
  renderer() {
    return this._renderer;
  }
}

export class DrawingPrimitive implements ISeriesPrimitive<Time> {
  private _chart: IChartApi | null = null;
  private _series: ISeriesApi<"Candlestick"> | null = null;
  private _requestUpdate: (() => void) | null = null;
  private _items: ChartDrawing[] = [];
  private _preview: ChartDrawing | null = null;
  private _selectedId: string | null = null;
  private _hidden = false;
  private _views: DrawingPaneView[] = [];

  attached(param: SeriesAttachedParameter<Time>): void {
    this._chart = param.chart as IChartApi;
    this._series = param.series as ISeriesApi<"Candlestick">;
    this._requestUpdate = param.requestUpdate;
    this._rebuild();
  }

  detached(): void {
    this._chart = null;
    this._series = null;
    this._requestUpdate = null;
    this._views = [];
  }

  setDrawings(
    items: ChartDrawing[],
    preview: ChartDrawing | null = null,
    selectedId: string | null = null,
    hidden = this._hidden
  ): void {
    this._items = items;
    this._preview = preview;
    this._selectedId = selectedId;
    this._hidden = hidden;
    this._rebuild();
    this._requestUpdate?.();
  }

  updateAllViews(): void {
    this._rebuild();
  }

  paneViews() {
    return this._views;
  }

  private _rebuild(): void {
    this._views = [
      new DrawingPaneView(
        new DrawingRenderer(
          this._items,
          this._preview,
          this._chart,
          this._series,
          this._selectedId,
          this._hidden
        )
      ),
    ];
  }
}

function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export function hitTestDrawing(
  chart: IChartApi,
  series: ISeriesApi<"Candlestick">,
  items: ChartDrawing[],
  x: number,
  y: number,
  tolerance = 9
): ChartDrawing | null {
  const timeScale = chart.timeScale();
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    const y1 = series.priceToCoordinate(item.p1.price);

    if (item.type === "hline") {
      if (y1 != null && Math.abs(y1 - y) <= tolerance) return item;
      continue;
    }

    if (item.type === "vline") {
      const x1 = timeScale.timeToCoordinate(item.p1.time as Time);
      if (x1 != null && Math.abs(x1 - x) <= tolerance) return item;
      continue;
    }

    if (item.type === "text") {
      const x1 = timeScale.timeToCoordinate(item.p1.time as Time);
      if (x1 != null && y1 != null && x >= x1 - 6 && x <= x1 + 110 && Math.abs(y - y1) <= 16) {
        return item;
      }
      continue;
    }

    if (!item.p2 || y1 == null) continue;
    const x1 = timeScale.timeToCoordinate(item.p1.time as Time);
    const x2 = timeScale.timeToCoordinate(item.p2.time as Time);
    const y2 = series.priceToCoordinate(item.p2.price);
    if (x1 == null || x2 == null || y2 == null) continue;

    if (item.type === "trend" || item.type === "arrow") {
      if (distToSegment(x, y, x1, y1, x2, y2) <= tolerance) return item;
      continue;
    }

    if (item.type === "ray") {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy) || 1;
      const ex = x1 + (dx / len) * 2000;
      const ey = y1 + (dy / len) * 2000;
      if (distToSegment(x, y, x1, y1, ex, ey) <= tolerance) return item;
      continue;
    }

    if (item.type === "channel") {
      const offset = Math.max(24, Math.abs(y2 - y1) * 0.45) / 2;
      if (
        distToSegment(x, y, x1, y1 - offset, x2, y2 - offset) <= tolerance ||
        distToSegment(x, y, x1, y1 + offset, x2, y2 + offset) <= tolerance ||
        distToSegment(x, y, x1, y1, x2, y2) <= tolerance
      ) {
        return item;
      }
      continue;
    }

    if (item.type === "rect" || item.type === "measure") {
      const left = Math.min(x1, x2);
      const right = Math.max(x1, x2);
      const top = Math.min(y1, y2);
      const bot = Math.max(y1, y2);
      if (x >= left - 4 && x <= right + 4 && y >= top - 4 && y <= bot + 4) return item;
      continue;
    }

    if (item.type === "long" || item.type === "short") {
      const isLong = item.type === "long";
      const entry = item.p1.price;
      const reward = isLong ? Math.max(0.0000001, item.p2.price - entry) : Math.max(0.0000001, entry - item.p2.price);
      const risk = reward / 2;
      const yTp = series.priceToCoordinate(isLong ? entry + reward : entry - reward);
      const ySl = series.priceToCoordinate(isLong ? entry - risk : entry + risk);
      if (yTp == null || ySl == null) continue;
      const left = Math.min(x1, x2);
      const right = Math.max(Math.max(x1, x2), left + 90);
      const top = Math.min(yTp, ySl);
      const bot = Math.max(yTp, ySl);
      if (x >= left - 4 && x <= right + 4 && y >= top - 4 && y <= bot + 4) return item;
      continue;
    }

    if (item.type === "fib") {
      const topPrice = Math.max(item.p1.price, item.p2.price);
      const botPrice = Math.min(item.p1.price, item.p2.price);
      const range = topPrice - botPrice || 1;
      const left = Math.min(x1, x2);
      const right = Math.max(Math.max(x1, x2), left + 80);
      if (x < left - 4 || x > right + 4) continue;
      for (const fib of FIB_LEVELS) {
        const py = series.priceToCoordinate(topPrice - range * fib.level);
        if (py != null && Math.abs(py - y) <= tolerance) return item;
      }
    }
  }
  return null;
}
