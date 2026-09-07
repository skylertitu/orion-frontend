"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { api, BrokerAccountPublic, type BrokerStatus } from "@/lib/api";
import { getUser } from "@/lib/auth";
import { toast } from "@/lib/toast";
import FloatingModal from "@/components/FloatingModal";

const BROKERS = [
  { id: "binance", label: "Binance", hint: "Spot · API key" },
  { id: "bybit", label: "Bybit", hint: "Spot · API key" },
  { id: "mt5", label: "MetaTrader 5", hint: "Puente EA" },
] as const;

function brokerMeta(id: string) {
  return BROKERS.find((b) => b.id === id) || { id, label: id, hint: "" };
}

function isWorking(status?: BrokerStatus) {
  return Boolean(status?.enabled && status?.connected);
}

const inputClass =
  "mt-1.5 w-full appearance-none border-b border-white/15 bg-transparent py-2 text-sm text-white outline-none placeholder:text-white/25 focus:border-gold [color-scheme:dark]";

function statusMeta(status: string) {
  if (status === "connected") return { className: "text-gold", label: "Conectado" };
  if (status === "disabled") return { className: "text-white/40", label: "Deshabilitado" };
  if (status === "error") return { className: "text-red-400", label: "Error" };
  return { className: "text-white/40", label: status || "Pendiente" };
}

const emptyForm = {
  brokerId: "binance",
  accountName: "",
  accountType: "spot",
  environment: "mainnet",
  executionMode: "demo" as "demo" | "live",
  apiKey: "",
  apiSecret: "",
  isPrimary: false,
};

export default function BrokerAccountsPanel() {
  const [accounts, setAccounts] = useState<BrokerAccountPublic[]>([]);
  const [statuses, setStatuses] = useState<BrokerStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [testingId, setTestingId] = useState<number | null>(null);
  const [modeId, setModeId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(emptyForm);

  const load = useCallback(async () => {
    const current = getUser();
    if (!current?.id) {
      setLoading(false);
      toast.error("Sesión no encontrada. Vuelve a iniciar sesión.");
      return;
    }
    setLoading(true);
    const [accountsRes, brokersRes] = await Promise.all([
      api.brokerAccounts.list(),
      api.engine.brokers(),
    ]);
    if (accountsRes.success && accountsRes.data) {
      setAccounts(accountsRes.data);
    } else {
      toast.error(accountsRes.error || "No se pudieron cargar las cuentas");
    }
    if (brokersRes.success && Array.isArray(brokersRes.data)) {
      setStatuses(brokersRes.data);
    } else {
      setStatuses([
        { id: "binance", label: "Binance", connected: true, enabled: true },
        { id: "bybit", label: "Bybit", connected: true, enabled: true },
        { id: "mt5", label: "MetaTrader 5", connected: false, enabled: false },
      ]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const availableBrokers = useMemo(() => {
    return BROKERS.filter((b) => {
      const status = statuses.find((s) => s.id === b.id);
      if (b.id === "mt5") {
        // Se puede registrar la cuenta aunque el EA aún no conteste el PING.
        return Boolean(status?.enabled) || isWorking(status);
      }
      return isWorking(status);
    });
  }, [statuses]);

  function closeForm() {
    setShowForm(false);
    setForm(emptyForm);
  }

  function openForm(brokerId?: string) {
    const id =
      brokerId && availableBrokers.some((b) => b.id === brokerId)
        ? brokerId
        : availableBrokers[0]?.id;
    if (!id) {
      toast.error("Ningún broker está activo ahora.");
      return;
    }
    setForm({
      ...emptyForm,
      brokerId: id,
      accountType: id === "mt5" ? "demo" : "spot",
      environment: "mainnet",
      executionMode: "demo",
    });
    setShowForm(true);
  }

  function selectBroker(brokerId: string) {
    setForm((f) => ({
      ...f,
      brokerId,
      accountType: brokerId === "mt5" ? (f.executionMode === "live" ? "live" : "demo") : "spot",
      environment: "mainnet",
    }));
  }

  async function handleTest(accountId: number) {
    const current = getUser();
    if (!current) return;
    setTestingId(accountId);
    const res = await api.brokerAccounts.test(current.id, accountId);
    if (res.success && res.data) {
      setAccounts((prev) => prev.map((a) => (a.id === accountId ? res.data!.account : a)));
      toast.success("Conexión verificada");
    } else {
      toast.error(res.error || "No se pudo probar la conexión");
    }
    setTestingId(null);
  }

  async function handleMode(accountId: number, mode: "demo" | "live") {
    const current = getUser();
    if (!current) return;
    if (
      mode === "live" &&
      !window.confirm(
        "¿Pasar esta cuenta a LIVE?\nLas siguientes órdenes se enviarán de verdad al broker. Empieza en DEMO si aún estás probando."
      )
    ) {
      return;
    }
    setModeId(accountId);
    const res = await api.brokerAccounts.setMode(current.id, accountId, mode);
    if (res.success && res.data) {
      setAccounts((prev) => prev.map((a) => (a.id === accountId ? res.data! : a)));
      toast.success(res.message || (mode === "live" ? "Cuenta en LIVE" : "Cuenta en DEMO"));
    } else {
      toast.error(res.error || "No se pudo cambiar el modo");
    }
    setModeId(null);
  }

  async function handlePrimary(accountId: number) {
    const current = getUser();
    if (!current) return;
    const res = await api.brokerAccounts.setPrimary(current.id, accountId);
    if (res.success) load();
    else toast.error(res.error || "No se pudo marcar como principal");
  }

  async function handleDelete(accountId: number) {
    const current = getUser();
    if (!current || !confirm("¿Eliminar esta cuenta?")) return;
    const res = await api.brokerAccounts.delete(current.id, accountId);
    if (res.success) load();
    else toast.error(res.error || "No se pudo eliminar la cuenta");
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    const current = getUser();
    if (!current) return;
    if (!availableBrokers.some((b) => b.id === form.brokerId)) {
      toast.error("Ese broker no está activo. Elige uno que funcione.");
      return;
    }

    setSaving(true);
    const res = await api.brokerAccounts.create({
      userId: current.id,
      brokerId: form.brokerId,
      accountName: form.accountName.trim(),
      accountType: form.brokerId === "mt5" ? form.executionMode : form.accountType,
      environment: form.executionMode === "demo" ? "testnet" : "mainnet",
      isPrimary: form.isPrimary,
      meta: { executionMode: form.executionMode },
      credentials: {
        apiKey: form.apiKey || undefined,
        apiSecret: form.apiSecret || undefined,
      },
    });
    if (res.success) {
      closeForm();
      toast.success(
        form.executionMode === "demo"
          ? "Cuenta DEMO guardada. En el desk usa modo Demo para operar sin riesgo."
          : "Cuenta REAL guardada. Cambia el desk a Real solo cuando quieras dinero de verdad."
      );
      load();
    } else {
      toast.error(res.error || "Error al crear cuenta");
    }
    setSaving(false);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-white">Brokers</h2>
          <p className="text-xs text-white/40">Pruebas manuales de compra/venta. Nacen en DEMO.</p>
        </div>
        {availableBrokers.length > 0 && (
          <button
            type="button"
            onClick={() => openForm()}
            className="text-[13px] text-gold hover:text-gold-light"
          >
            + Conectar broker
          </button>
        )}
      </div>

      {loading ? (
        <p className="py-10 text-center text-sm text-white/35">Cargando brokers…</p>
      ) : accounts.length === 0 ? (
        <div className="border border-dashed border-white/10 px-6 py-8">
          <p className="text-center text-sm text-white">Ningún broker conectado</p>
          <p className="mx-auto mt-1 max-w-md text-center text-xs text-white/40">
            {availableBrokers.length === 0
              ? "Ningún broker está activo en el servidor ahora. Cuando Binance, Bybit o MT5 respondan, aparecerán aquí."
              : "Elige uno para pruebas manuales. Lucy no opera con estas cuentas."}
          </p>
          {availableBrokers.length > 0 && (
            <div
              className={`mt-5 grid gap-3 ${
                availableBrokers.length >= 3
                  ? "sm:grid-cols-3"
                  : availableBrokers.length === 2
                    ? "sm:grid-cols-2"
                    : ""
              }`}
            >
              {availableBrokers.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => openForm(b.id)}
                  className="border border-white/10 px-4 py-4 text-left hover:border-gold/40"
                >
                  <div className="text-sm text-white">{b.label}</div>
                  <div className="mt-1 text-[11px] text-white/35">{b.hint}</div>
                  <div className="mt-3 text-[12px] text-gold">Conectar</div>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {accounts.map((acc) => {
            const live = (acc.executionMode || "demo") === "live";
            const status = statusMeta(acc.status);
            return (
              <article
                key={`broker-${acc.id}`}
                className={`border p-4 ${
                  acc.isPrimary ? "border-gold/30 bg-gold/[0.04]" : "border-white/10"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate text-sm text-white">{acc.accountName}</h3>
                    {acc.isPrimary && <span className="text-[11px] text-gold">Principal</span>}
                    <span className={`text-[11px] ${live ? "text-red-300" : "text-white/40"}`}>
                      {live ? "Live" : "Demo"}
                    </span>
                    <span className={`text-[11px] ${status.className}`}>{status.label}</span>
                  </div>
                  <div className="mt-1 text-xs uppercase tracking-wide text-white/35">
                    {brokerMeta(acc.brokerId).label}
                  </div>
                  {acc.lastError && <p className="mt-2 break-words text-xs text-red-400">{acc.lastError}</p>}
                </div>
                <div className="mt-4 flex flex-wrap justify-end gap-4">
                  <button
                    type="button"
                    onClick={() => handleTest(acc.id)}
                    disabled={testingId === acc.id}
                    className="text-[12px] text-gold hover:text-gold-light disabled:opacity-40"
                  >
                    {testingId === acc.id ? "Probando…" : "Probar"}
                  </button>
                  {!acc.isPrimary && (
                    <button
                      type="button"
                      onClick={() => handlePrimary(acc.id)}
                      className="text-[12px] text-white/40 hover:text-white"
                    >
                      Principal
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={modeId === acc.id}
                    onClick={() => void handleMode(acc.id, live ? "demo" : "live")}
                    className={`text-[12px] ${live ? "text-white/50 hover:text-white" : "text-red-300 hover:text-red-200"}`}
                  >
                    {modeId === acc.id ? "…" : live ? "Volver a demo" : "Pasar a live"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(acc.id)}
                    className="text-[12px] text-white/30 hover:text-red-400"
                  >
                    Eliminar
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <FloatingModal
        open={showForm}
        onClose={closeForm}
        title="Conectar broker"
        subtitle="API keys reales. La cuenta nace en DEMO."
        wide
      >
        <form onSubmit={handleCreate} className="space-y-5">
          <div
            className={`grid gap-2 ${
              availableBrokers.length >= 3
                ? "sm:grid-cols-3"
                : availableBrokers.length === 2
                  ? "sm:grid-cols-2"
                  : ""
            }`}
          >
            {availableBrokers.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => selectBroker(b.id)}
                className={`border px-3 py-3 text-left ${
                  form.brokerId === b.id
                    ? "border-gold/50 text-gold"
                    : "border-white/10 text-white hover:border-white/25"
                }`}
              >
                <div className="text-sm">{b.label}</div>
                <div className="mt-0.5 text-[11px] text-white/35">{b.hint}</div>
              </button>
            ))}
          </div>
          <label className="block text-[12px] text-white/40">
            Nombre
            <input
              value={form.accountName}
              onChange={(e) => setForm((f) => ({ ...f, accountName: e.target.value }))}
              required
              placeholder={form.brokerId === "mt5" ? "Ej. MT5 demo broker" : "Ej. Binance desk"}
              className={inputClass}
            />
          </label>

          <div>
            <p className="text-[12px] text-white/40">Modo de esta cuenta</p>
            <div className="mt-2 flex gap-4">
              <button
                type="button"
                onClick={() =>
                  setForm((f) => ({
                    ...f,
                    executionMode: "demo",
                    accountType: f.brokerId === "mt5" ? "demo" : f.accountType,
                    environment: "mainnet",
                  }))
                }
                className={`text-[13px] ${form.executionMode === "demo" ? "text-gold" : "text-white/35 hover:text-white"}`}
              >
                Demo
              </button>
              <button
                type="button"
                onClick={() => {
                  const ok = window.confirm(
                    "¿Marcar esta cuenta como REAL?\nSi el desk también está en Real, las órdenes pueden mover dinero de verdad."
                  );
                  if (!ok) return;
                  setForm((f) => ({
                    ...f,
                    executionMode: "live",
                    accountType: f.brokerId === "mt5" ? "live" : f.accountType,
                    environment: "mainnet",
                  }));
                }}
                className={`text-[13px] ${form.executionMode === "live" ? "text-red-300" : "text-white/35 hover:text-white"}`}
              >
                Real
              </button>
            </div>
          </div>

          {form.brokerId !== "mt5" && (
            <>
              <label className="block text-[12px] text-white/40">
                API Key
                <input
                  value={form.apiKey}
                  onChange={(e) => setForm((f) => ({ ...f, apiKey: e.target.value }))}
                  className={inputClass}
                  autoComplete="off"
                />
              </label>
              <label className="block text-[12px] text-white/40">
                API Secret
                <input
                  type="password"
                  value={form.apiSecret}
                  onChange={(e) => setForm((f) => ({ ...f, apiSecret: e.target.value }))}
                  className={inputClass}
                  autoComplete="off"
                />
              </label>
            </>
          )}

          {form.brokerId === "mt5" ? (
            <div className="space-y-2 border border-white/10 px-3 py-3 text-[12px] leading-relaxed text-white/45">
              <p className="text-white/70">Cómo se conecta MetaTrader (DEMO o real del broker)</p>
              <ol className="list-decimal space-y-1 pl-4">
                <li>Abre MetaTrader e inicia sesión con tu cuenta <span className="text-white/70">demo del broker</span> (o real).</li>
                <li>Instala y compila el EA <span className="text-gold">OrionBridge</span> (`autotrading-back/backend/metatrader/`).</li>
                <li>Arrástralo a un gráfico. Activa DLL e “operaciones en vivo”.</li>
                <li>En backend: `MT_ENABLED=true` y reinicia. El EA debe responder PING.</li>
                <li>Aquí solo das un nombre y eliges Demo/Real de Orion. No hay API key de MT5.</li>
              </ol>
              <p>
                Demo en Orion = órdenes simuladas dentro de Orion. Demo del broker MT5 = cuenta de práctica de MetaTrader. Pueden usarse juntas.
              </p>
            </div>
          ) : (
            <p className="text-[11px] text-white/35">
              Pega las API keys. Recomendado nacer en DEMO; pasa a Real solo cuando el desk también esté en Real.
            </p>
          )}
          <div className="flex justify-end gap-4 pt-1">
            <button type="button" onClick={closeForm} className="text-[13px] text-white/40 hover:text-white">
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="text-[13px] text-gold hover:text-gold-light disabled:opacity-40"
            >
              {saving ? "Guardando…" : "Guardar"}
            </button>
          </div>
        </form>
      </FloatingModal>
    </div>
  );
}
