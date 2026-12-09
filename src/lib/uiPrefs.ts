const STORAGE_KEY = "orion_ui_ajustes_v2";

export type DeskMode = "demo" | "live";

export type UiPrefs = {
  confirmOrders: boolean;
  toastSound: boolean;
  deskMode: DeskMode;
};

export const DEFAULT_UI_PREFS: UiPrefs = {
  confirmOrders: true,
  toastSound: false,
  deskMode: "demo",
};

type Listener = () => void;
const listeners = new Set<Listener>();

function normalize(raw: Partial<UiPrefs> | null | undefined): UiPrefs {
  return {
    confirmOrders: raw?.confirmOrders !== false,
    toastSound: Boolean(raw?.toastSound),
    deskMode: raw?.deskMode === "live" ? "live" : "demo",
  };
}

export function loadUiPrefs(): UiPrefs {
  if (typeof window === "undefined") return { ...DEFAULT_UI_PREFS };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_UI_PREFS };
    return normalize(JSON.parse(raw) as Partial<UiPrefs>);
  } catch {
    return { ...DEFAULT_UI_PREFS };
  }
}

export function saveUiPrefs(patch: Partial<UiPrefs>): UiPrefs {
  const next = normalize({ ...loadUiPrefs(), ...patch });
  if (typeof window === "undefined") return next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* ignore quota / private mode */
  }
  listeners.forEach((fn) => fn());
  return next;
}

export function getDeskMode(): DeskMode {
  return loadUiPrefs().deskMode;
}

export function getEffectiveDeskMode(isAdmin: boolean): DeskMode {
  if (!isAdmin) return "live";
  return loadUiPrefs().deskMode;
}

export function setDeskMode(mode: DeskMode): DeskMode {
  return saveUiPrefs({ deskMode: mode }).deskMode;
}

export function subscribeUiPrefs(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
