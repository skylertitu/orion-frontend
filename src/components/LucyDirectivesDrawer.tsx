"use client";

import { useEffect, useState } from "react";
import { api, type LucyCustomRule, type LucyDirectivesConfig } from "@/lib/api";
import { toast } from "@/lib/toast";

interface LucyDirectivesDrawerProps {
  open: boolean;
  onClose: () => void;
}

export default function LucyDirectivesDrawer({ open, onClose }: LucyDirectivesDrawerProps) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [config, setConfig] = useState<LucyDirectivesConfig | null>(null);
  const [newRuleTitle, setNewRuleTitle] = useState("");
  const [newRuleContent, setNewRuleContent] = useState("");

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    void api.lucy.getDirectives().then((res) => {
      if (cancelled) return;
      if (res.success && res.data) setConfig(res.data);
      else toast.error(res.error || "No se pudieron cargar las directrices");
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [open]);

  if (!open) return null;

  function patchMetric(key: keyof LucyDirectivesConfig["metrics"], value: string) {
    if (!config) return;
    const n = Number(value);
    setConfig({
      ...config,
      metrics: { ...config.metrics, [key]: Number.isFinite(n) ? n : config.metrics[key] },
    });
  }

  function patchRisk(key: "defaultStopLossPct" | "defaultTakeProfitPct" | "maxRiskPerTradePct" | "minConfidence", value: string) {
    if (!config) return;
    const n = Number(value);
    setConfig({
      ...config,
      riskRules: { ...config.riskRules, [key]: Number.isFinite(n) ? n : config.riskRules[key] },
    });
  }

  function addCustomRule() {
    if (!config || !newRuleTitle.trim()) return;
    const rule: LucyCustomRule = {
      id: `rule_${Date.now()}`,
      title: newRuleTitle.trim(),
      content: newRuleContent.trim(),
      enabled: true,
    };
    setConfig({ ...config, customRules: [...config.customRules, rule] });
    setNewRuleTitle("");
    setNewRuleContent("");
  }

  function toggleRule(id: string) {
    if (!config) return;
    setConfig({
      ...config,
      customRules: config.customRules.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)),
    });
  }

  function removeRule(id: string) {
    if (!config) return;
    setConfig({
      ...config,
      customRules: config.customRules.filter((r) => r.id !== id),
    });
  }

  async function handleSave() {
    if (!config) return;
    setSaving(true);
    const res = await api.lucy.saveDirectives({
      systemPrompt: config.systemPrompt,
      riskRules: config.riskRules,
      metrics: config.metrics,
      customRules: config.customRules,
    });
    setSaving(false);
    if (res.success && res.data) {
      setConfig(res.data);
      toast.success("Directrices y métricas de Lucy actualizadas");
    } else {
      toast.error(res.error || "No se pudieron guardar las directrices");
    }
  }

  async function handleReset() {
    setSaving(true);
    const res = await api.lucy.resetDirectives();
    setSaving(false);
    if (res.success && res.data) {
      setConfig(res.data);
      toast.success("Directrices restauradas a valores de Orion");
    } else {
      toast.error(res.error || "No se pudieron restaurar las directrices");
    }
  }

  const inputClass =
    "mt-1 w-full border-b border-white/15 bg-transparent py-1 font-mono text-xs text-white outline-none focus:border-gold";

  return (
    <>
      <button
        type="button"
        aria-label="Cerrar panel de directrices"
        onClick={onClose}
        className="fixed inset-0 z-40 bg-black/55 backdrop-blur-xs"
      />
      <aside className="fixed inset-y-0 right-0 z-50 flex w-[min(100vw,26rem)] flex-col border-l border-white/10 bg-[#090a0f]/96 text-white shadow-2xl backdrop-blur-xl">
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-white/[0.08] px-5">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-[0.16em] text-gold">
              Directrices de Lucy
            </h2>
            <p className="text-[11px] text-zinc-500">Métricas y reglas activas del motor</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-sm text-zinc-400 transition hover:text-white"
            aria-label="Cerrar"
          >
            ×
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto scrollbar-none px-5 py-4 space-y-6">
          {loading || !config ? (
            <p className="py-10 text-center text-xs text-zinc-500">Cargando directrices...</p>
          ) : (
            <>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-widest text-zinc-500">
                  Directriz maestra (Contexto de Lucy)
                </label>
                <textarea
                  rows={4}
                  value={config.systemPrompt}
                  onChange={(e) => setConfig({ ...config, systemPrompt: e.target.value })}
                  className="mt-2 w-full resize-none border-b border-white/15 bg-transparent py-1.5 text-xs leading-relaxed text-zinc-100 outline-none focus:border-gold"
                />
              </div>

              <div className="space-y-3 border-t border-white/[0.07] pt-4">
                <span className="block text-[10px] font-bold uppercase tracking-widest text-zinc-500">
                  Gestión de riesgo y confianza
                </span>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] text-zinc-500">Stop Loss %</label>
                    <input
                      type="number"
                      step="0.1"
                      value={config.riskRules.defaultStopLossPct}
                      onChange={(e) => patchRisk("defaultStopLossPct", e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-zinc-500">Take Profit %</label>
                    <input
                      type="number"
                      step="0.1"
                      value={config.riskRules.defaultTakeProfitPct}
                      onChange={(e) => patchRisk("defaultTakeProfitPct", e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-zinc-500">Riesgo máx. %</label>
                    <input
                      type="number"
                      step="0.1"
                      value={config.riskRules.maxRiskPerTradePct}
                      onChange={(e) => patchRisk("maxRiskPerTradePct", e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-zinc-500">Confianza mín. (0-1)</label>
                    <input
                      type="number"
                      step="0.05"
                      min="0.1"
                      max="0.99"
                      value={config.riskRules.minConfidence}
                      onChange={(e) => patchRisk("minConfidence", e.target.value)}
                      className={inputClass}
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-3 border-t border-white/[0.07] pt-4">
                <span className="block text-[10px] font-bold uppercase tracking-widest text-zinc-500">
                  Métricas técnicas de análisis
                </span>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[10px] text-zinc-500">RSI Periodo</label>
                    <input
                      type="number"
                      value={config.metrics.rsiPeriod}
                      onChange={(e) => patchMetric("rsiPeriod", e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-zinc-500">Sobreventa</label>
                    <input
                      type="number"
                      value={config.metrics.rsiOversold}
                      onChange={(e) => patchMetric("rsiOversold", e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-zinc-500">Sobrecompra</label>
                    <input
                      type="number"
                      value={config.metrics.rsiOverbought}
                      onChange={(e) => patchMetric("rsiOverbought", e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-zinc-500">EMA Rápida</label>
                    <input
                      type="number"
                      value={config.metrics.emaFast}
                      onChange={(e) => patchMetric("emaFast", e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-zinc-500">EMA Lenta</label>
                    <input
                      type="number"
                      value={config.metrics.emaSlow}
                      onChange={(e) => patchMetric("emaSlow", e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-zinc-500">SMA</label>
                    <input
                      type="number"
                      value={config.metrics.smaPeriod}
                      onChange={(e) => patchMetric("smaPeriod", e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-zinc-500">MACD Fast</label>
                    <input
                      type="number"
                      value={config.metrics.macdFast}
                      onChange={(e) => patchMetric("macdFast", e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-zinc-500">MACD Slow</label>
                    <input
                      type="number"
                      value={config.metrics.macdSlow}
                      onChange={(e) => patchMetric("macdSlow", e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-zinc-500">MACD Sig</label>
                    <input
                      type="number"
                      value={config.metrics.macdSignal}
                      onChange={(e) => patchMetric("macdSignal", e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-zinc-500">BB Periodo</label>
                    <input
                      type="number"
                      value={config.metrics.bbPeriod}
                      onChange={(e) => patchMetric("bbPeriod", e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-zinc-500">BB Desv.</label>
                    <input
                      type="number"
                      step="0.1"
                      value={config.metrics.bbStdDev}
                      onChange={(e) => patchMetric("bbStdDev", e.target.value)}
                      className={inputClass}
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-3 border-t border-white/[0.07] pt-4">
                <span className="block text-[10px] font-bold uppercase tracking-widest text-zinc-500">
                  Reglas operativas ({config.customRules.length})
                </span>

                <div className="divide-y divide-white/[0.06]">
                  {config.customRules.map((r) => (
                    <div key={r.id} className="flex items-start justify-between gap-3 py-2.5">
                      <button
                        type="button"
                        onClick={() => toggleRule(r.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              r.enabled ? "bg-emerald-400" : "bg-zinc-600"
                            }`}
                          />
                          <span
                            className={`text-xs font-semibold ${
                              r.enabled ? "text-zinc-100" : "text-zinc-500 line-through"
                            }`}
                          >
                            {r.title}
                          </span>
                        </div>
                        {r.content && (
                          <p className="mt-0.5 pl-3.5 text-[11px] leading-snug text-zinc-500">
                            {r.content}
                          </p>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeRule(r.id)}
                        className="text-xs text-zinc-600 transition hover:text-red-400"
                        title="Eliminar regla"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>

                <div className="space-y-2 pt-2">
                  <input
                    type="text"
                    placeholder="Nueva regla (ej. Evitar noticias de alto impacto)"
                    value={newRuleTitle}
                    onChange={(e) => setNewRuleTitle(e.target.value)}
                    className={inputClass}
                  />
                  <input
                    type="text"
                    placeholder="Detalle operativo opcional..."
                    value={newRuleContent}
                    onChange={(e) => setNewRuleContent(e.target.value)}
                    className={inputClass}
                  />
                  <button
                    type="button"
                    onClick={addCustomRule}
                    disabled={!newRuleTitle.trim()}
                    className="text-xs font-semibold text-gold transition hover:text-gold-light disabled:opacity-35"
                  >
                    + Agregar regla
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-white/[0.08] px-5 py-3.5">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleReset()}
            className="text-xs font-medium text-zinc-400 transition hover:text-white disabled:opacity-40"
          >
            Restaurar
          </button>
          <button
            type="button"
            disabled={saving || !config}
            onClick={() => void handleSave()}
            className="rounded-xl bg-gold px-4 py-2 text-xs font-bold text-black shadow-[0_0_20px_rgba(20,184,166,0.3)] transition hover:bg-gold-light disabled:opacity-40"
          >
            {saving ? "Guardando..." : "Guardar directrices"}
          </button>
        </div>
      </aside>
    </>
  );
}
