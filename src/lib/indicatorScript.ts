import {
  BLANK_SCRIPT,
  DEFAULT_SCRIPTS,
  migrateIndicatorScripts,
  normalizeIndicatorCategory,
  type IndicatorBar,
  type IndicatorScript,
  type ScriptResult,
} from "./indicatorCore";

export {
  BLANK_SCRIPT,
  DEFAULT_SCRIPTS,
  HAGAMOS_SCRIPT,
  INDICATOR_CATEGORIES,
  indicatorCategoryLabel,
  inferIndicatorCategory,
  looksLikeHagamosProfits,
  looksLikePineScript,
  migrateIndicatorScripts,
  normalizeIndicatorCategory,
  runIndicatorScript,
  type IndicatorBar,
  type IndicatorCategory,
  type IndicatorScript,
  type ScriptBox,
  type ScriptHLine,
  type ScriptPlot,
  type ScriptRay,
  type ScriptResult,
} from "./indicatorCore";

const STORAGE_KEY = "orion_indicator_scripts_v1";

function normalizeScript(raw: Partial<IndicatorScript>, fallbackId: string): IndicatorScript | null {
  if (!raw || typeof raw.source !== "string" || raw.source.length >= 200_000) return null;
  const name = typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : "Indicador";
  return {
    id: typeof raw.id === "string" && raw.id ? raw.id : fallbackId,
    name,
    enabled: raw.enabled !== false && raw.blocked !== true,
    blocked: raw.blocked === true,
    sourceHash: typeof raw.sourceHash === "string" ? raw.sourceHash : undefined,
    source: raw.source,
    category: normalizeIndicatorCategory(raw.category, name, raw.source),
  };
}

export function newIndicatorScript(overrides?: Partial<IndicatorScript>): IndicatorScript {
  const source = overrides?.source ?? BLANK_SCRIPT;
  const name = overrides?.name ?? "Nuevo indicador";
  return {
    id: `script_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    enabled: true,
    ...overrides,
    name,
    source,
    category: normalizeIndicatorCategory(overrides?.category, name, source),
  };
}

export function loadIndicatorScripts(): IndicatorScript[] {
  if (typeof window === "undefined") return DEFAULT_SCRIPTS.map((s) => ({ ...s }));
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SCRIPTS.map((s) => ({ ...s }));
    const parsed = JSON.parse(raw) as Partial<IndicatorScript>[];
    if (!Array.isArray(parsed)) return DEFAULT_SCRIPTS.map((s) => ({ ...s }));
    const list = migrateIndicatorScripts(
      parsed
        .map((item, index) => normalizeScript(item, `script_loaded_${index}`))
        .filter((item): item is IndicatorScript => item != null)
    );
    const serialized = JSON.stringify(list);
    if (serialized !== raw) saveIndicatorScripts(list);
    return list;
  } catch {
    return DEFAULT_SCRIPTS.map((s) => ({ ...s }));
  }
}

export function saveIndicatorScripts(scripts: IndicatorScript[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(scripts));
  } catch {
    /* ignore */
  }
}

type WorkerJob = {
  resolve: (results: ScriptResult[]) => void;
  reject: (error: Error) => void;
};

let indicatorWorker: Worker | null = null;
let workerWarmedUp = false;
let workerSeq = 0;
const workerJobs = new Map<number, WorkerJob>();

function resetIndicatorWorker(): void {
  indicatorWorker?.terminate();
  indicatorWorker = null;
  workerWarmedUp = false;
}

function getIndicatorWorker(): Worker | null {
  if (typeof window === "undefined" || typeof Worker === "undefined") return null;
  if (indicatorWorker) return indicatorWorker;
  try {
    indicatorWorker = new Worker(new URL("./indicator.worker.ts", import.meta.url), { type: "module" });
    indicatorWorker.onmessage = (event: MessageEvent) => {
      workerWarmedUp = true;
      const { id, results, error } = event.data as {
        id: number;
        results?: ScriptResult[];
        error?: string;
      };
      const job = workerJobs.get(id);
      if (!job) return;
      workerJobs.delete(id);
      if (error) job.reject(new Error(error));
      else job.resolve(results || []);
    };
    indicatorWorker.onerror = () => {
      for (const job of workerJobs.values()) {
        job.reject(new Error("El aislador de indicadores falló"));
      }
      workerJobs.clear();
      resetIndicatorWorker();
    };
    return indicatorWorker;
  } catch {
    return null;
  }
}

function sandboxFailure(scripts: IndicatorScript[], message: string): ScriptResult[] {
  return scripts.map((script) => ({
    id: script.id,
    title: script.name || "Script",
    overlay: true,
    plots: [],
    hlines: [],
    boxes: [],
    rays: [],
    error: message,
  }));
}

/** Runs indicator scripts in a Web Worker so they cannot touch localStorage or the page. */
export async function runIndicatorScriptsSandboxed(
  scripts: IndicatorScript[],
  bars: IndicatorBar[]
): Promise<ScriptResult[]> {
  if (!scripts.length || !bars.length) return [];

  const worker = getIndicatorWorker();
  if (!worker) {
    return sandboxFailure(scripts, "No se pudo aislar la ejecución de indicadores");
  }
  const id = ++workerSeq;
  const timeoutMs = workerWarmedUp ? 4500 : 12000;
  try {
    return await new Promise<ScriptResult[]>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        workerJobs.delete(id);
        if (workerWarmedUp) {
          resetIndicatorWorker();
        }
        reject(new Error("El indicador tardó demasiado"));
      }, timeoutMs);
      workerJobs.set(id, {
        resolve: (results) => {
          window.clearTimeout(timer);
          resolve(results);
        },
        reject: (error) => {
          window.clearTimeout(timer);
          reject(error);
        },
      });
      worker.postMessage({ id, scripts, bars });
    });
  } catch (err: unknown) {
    return sandboxFailure(scripts, err instanceof Error ? err.message : "Error al ejecutar indicadores");
  }
}

export function extraScriptPaneHeight(scripts: IndicatorScript[]): number {
  return scripts.filter((s) => s.enabled).length > 0
    ? scripts.filter((s) => {
        if (!s.enabled) return false;
        const overlayHint = /overlay\s*:\s*false/.test(s.source);
        return overlayHint;
      }).length * 120
    : 0;
}
