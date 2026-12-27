export type ConfirmTone = "default" | "danger";

export interface ConfirmOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmTone;
}

export interface ConfirmRequest extends Required<ConfirmOptions> {
  id: string;
  resolve: (value: boolean) => void;
}

type Listener = (req: ConfirmRequest | null) => void;

interface ConfirmBus {
  listeners: Set<Listener>;
  activeRequest: ConfirmRequest | null;
  seq: number;
}

function getBus(): ConfirmBus {
  const g = globalThis as unknown as { __orionConfirmBus?: ConfirmBus };
  if (!g.__orionConfirmBus) {
    g.__orionConfirmBus = {
      listeners: new Set<Listener>(),
      activeRequest: null,
      seq: 0,
    };
  }
  return g.__orionConfirmBus;
}

function notify() {
  const bus = getBus();
  bus.listeners.forEach((fn) => fn(bus.activeRequest));
}

export function subscribeConfirm(listener: Listener): () => void {
  const bus = getBus();
  bus.listeners.add(listener);
  listener(bus.activeRequest);
  return () => {
    bus.listeners.delete(listener);
  };
}

export function resolveConfirm(result: boolean): void {
  const bus = getBus();
  if (!bus.activeRequest) return;
  const current = bus.activeRequest;
  bus.activeRequest = null;
  notify();
  current.resolve(result);
}

export function confirmAction(options: ConfirmOptions): Promise<boolean> {
  const bus = getBus();
  if (bus.activeRequest) {
    bus.activeRequest.resolve(false);
    bus.activeRequest = null;
  }

  // Fallback seguro si ConfirmHost aún no se montó tras HMR
  if (bus.listeners.size === 0 && typeof window !== "undefined") {
    return Promise.resolve(window.confirm(options.message));
  }

  return new Promise<boolean>((resolve) => {
    bus.activeRequest = {
      id: `confirm-${++bus.seq}`,
      title: options.title || "Confirmar acción",
      message: options.message,
      confirmLabel: options.confirmLabel || "Confirmar",
      cancelLabel: options.cancelLabel || "Cancelar",
      tone: options.tone || "default",
      resolve,
    };
    notify();
  });
}
