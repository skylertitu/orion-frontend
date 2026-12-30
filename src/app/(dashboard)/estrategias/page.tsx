"use client";

import { useEffect, useState } from "react";
import ModuleGate from "@/components/ModuleGate";
import PlanGate from "@/components/PlanGate";
import StrategyBlockBuilder, { type BuiltBotPayload } from "@/components/StrategyBlockBuilder";
import {
  api,
  type BacktestResult,
  type BrokerAccountPublic,
  type StrategyRecord,
} from "@/lib/api";
import { toast } from "@/lib/toast";
import { confirmAction } from "@/lib/confirm";

export default function EstrategiasPage() {
  const [items, setItems] = useState<StrategyRecord[]>([]);
  const [accounts, setAccounts] = useState<BrokerAccountPublic[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [backtesting, setBacktesting] = useState(false);
  const [backtest, setBacktest] = useState<BacktestResult | null>(null);

  async function load() {
    setLoading(true);
    const [strRes, accRes] = await Promise.all([api.strategies.list(), api.brokerAccounts.list()]);
    if (strRes.success && strRes.data) setItems(strRes.data);
    else toast.error(strRes.error || "No se pudieron cargar las estrategias");
    if (accRes.success && accRes.data) setAccounts(accRes.data);
    setLoading(false);
  }

  useEffect(() => {
    void load();
  }, []);

  async function handleSave(payload: BuiltBotPayload): Promise<StrategyRecord | null> {
    setSaving(true);
    const res = payload.editingId
      ? await api.strategies.update(payload.editingId, {
          name: payload.name,
          description: payload.description,
          config: payload.config,
        })
      : await api.strategies.create({
          name: payload.name,
          description: payload.description,
          config: payload.config,
        });
    setSaving(false);

    if (res.success && res.data) {
      const saved = res.data as StrategyRecord;
      setItems((prev) =>
        payload.editingId
          ? prev.map((s) => (s.id === saved.id ? saved : s))
          : [saved, ...prev]
      );
      toast.success(
        payload.editingId
          ? "Estrategia actualizada"
          : "Nueva estrategia guardada. Actívala en la pestaña Bots."
      );
      return saved;
    }
    toast.error(res.error || "No se pudo guardar la estrategia");
    return null;
  }

  async function handleBacktest(payload: BuiltBotPayload): Promise<void> {
    setBacktesting(true);
    setBacktest(null);
    const res = await api.strategies.backtest({
      broker: payload.broker === "mt5" ? "mt5" : payload.broker === "bybit" ? "bybit" : "binance",
      symbol: payload.symbol,
      interval: payload.interval,
      limit: 300,
      config: payload.config,
    });
    if (res.success && res.data) {
      setBacktest(res.data);
      toast.success(
        `Backtest: ${res.data.trades.length} trades · PnL ${res.data.totalPnlPct}% · Win ${res.data.winRate}%`
      );
    } else {
      toast.error(res.error || "No se pudo ejecutar el backtest");
    }
    setBacktesting(false);
  }

  async function handleToggle(item: StrategyRecord) {
    const res = await api.strategies.toggle(item.id);
    if (res.success && res.data) {
      const updated = res.data as StrategyRecord;
      setItems((prev) => prev.map((s) => (s.id === item.id ? updated : s)));
      const cfg = (item.config || {}) as unknown as Record<string, unknown>;
      const brokerId = String(cfg.broker || "mt5").toLowerCase();
      const brokerLabel =
        brokerId === "mt5" ? "MetaTrader 5" : brokerId === "bybit" ? "Bybit" : "Binance";
      const symbol = String(cfg.symbol || "").toUpperCase();
      const hasBrokerConnected = accounts.some(
        (a) => a.brokerId.toLowerCase() === brokerId && a.status === "connected"
      );

      if (updated.isActive) {
        if (!hasBrokerConnected) {
          toast.warning(
            `“${item.name}” encendida, pero falta conectar ${brokerLabel} en Conexiones para operar.`,
            "En espera de broker"
          );
        } else {
          toast.success(
            `“${item.name}” activa en ${brokerLabel}${symbol ? ` (${symbol})` : ""}.`,
            "Bot 24/7 activo"
          );
        }
      } else {
        toast.info(`“${item.name}” pausada.`, "Bot en pausa");
      }
    } else {
      toast.error(res.error || "No se pudo cambiar el estado");
    }
  }

  async function handleDelete(item: StrategyRecord) {
    const ok = await confirmAction({
      title: "Eliminar estrategia",
      message: `¿Seguro que deseas eliminar “${item.name}”?`,
      confirmLabel: "Eliminar",
      cancelLabel: "Cancelar",
      tone: "danger",
    });
    if (!ok) return;
    const res = await api.strategies.remove(item.id);
    if (res.success) {
      setItems((prev) => prev.filter((s) => s.id !== item.id));
      toast.success("Estrategia eliminada");
    } else {
      toast.error(res.error || "No se pudo eliminar");
    }
  }

  return (
    <ModuleGate moduleId="worker">
      <PlanGate capability="strategies_auto">
        <div className="h-full w-full overflow-hidden">
          <StrategyBlockBuilder
            accounts={accounts}
            strategies={items}
            loadingStrategies={loading}
            saving={saving}
            backtesting={backtesting}
            backtest={backtest}
            onClearBacktest={() => setBacktest(null)}
            onSave={handleSave}
            onBacktest={handleBacktest}
            onToggleStrategy={handleToggle}
            onDeleteStrategy={handleDelete}
          />
        </div>
      </PlanGate>
    </ModuleGate>
  );
}
