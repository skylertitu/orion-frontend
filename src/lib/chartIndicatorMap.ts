const STORAGE_KEY = "orion_chart_indicators_v1";

export type ChartIndicatorMap = Record<string, string[]>;

export function hasSavedChartIndicatorMap(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

export function loadChartIndicatorMap(): ChartIndicatorMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") return {};
    const clean: ChartIndicatorMap = {};
    for (const [sym, val] of Object.entries(parsed)) {
      if (Array.isArray(val)) {
        clean[sym.toUpperCase()] = val.filter((id): id is string => typeof id === "string" && id.length > 0);
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveChartIndicatorMap(map: ChartIndicatorMap): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    /* ignore storage quota errors */
  }
}

export function getSymbolIndicatorIds(map: ChartIndicatorMap, symbol: string): string[] {
  const key = symbol.toUpperCase();
  return Array.isArray(map[key]) ? map[key] : [];
}

export function setSymbolIndicatorEnabled(
  map: ChartIndicatorMap,
  symbol: string,
  scriptId: string,
  enabled: boolean
): ChartIndicatorMap {
  const key = symbol.toUpperCase();
  const current = new Set(getSymbolIndicatorIds(map, key));
  if (enabled) current.add(scriptId);
  else current.delete(scriptId);
  return {
    ...map,
    [key]: Array.from(current),
  };
}

export function setSymbolIndicatorIds(
  map: ChartIndicatorMap,
  symbol: string,
  ids: string[]
): ChartIndicatorMap {
  const key = symbol.toUpperCase();
  return {
    ...map,
    [key]: Array.from(new Set(ids)),
  };
}
