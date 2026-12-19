"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { formatMarketPair } from "@/lib/markets";

interface IndicatorSourceDrawerProps {
  open: boolean;
  name: string;
  categoryLabel: string;
  source: string;
  symbol: string;
  activeOnChart: boolean;
  blocked?: boolean;
  error?: string;
  canEdit: boolean;
  onSaveSource: (nextSource: string) => void;
  onClose: () => void;
}

export default function IndicatorSourceDrawer({
  open,
  name,
  categoryLabel,
  source,
  symbol,
  activeOnChart,
  blocked = false,
  error,
  canEdit,
  onSaveSource,
  onClose,
}: IndicatorSourceDrawerProps) {
  const [draft, setDraft] = useState(source);
  const [expanded, setExpanded] = useState(false);
  const lineNumRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDraft(source);
  }, [source, name, open]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (canEdit && !blocked && draft !== source) {
          onSaveSource(draft);
        }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, canEdit, blocked, draft, source, onSaveSource, onClose]);

  const lineCount = useMemo(() => Math.max(1, draft.split("\n").length), [draft]);
  const dirty = draft !== source;

  if (!open) return null;

  return (
    <div
      className={`shrink-0 border-t border-gold/30 bg-[#07080c] flex flex-col transition-[height] duration-200 ${
        expanded ? "h-[390px]" : "h-[250px]"
      }`}
    >
      {/* Header bar */}
      <div className="flex h-10 shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#0b0c12] px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="h-2 w-2 shrink-0 rounded-full bg-gold" />
          <span className="truncate text-xs font-bold text-white">{name}</span>
          <span className="hidden rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-medium text-zinc-400 sm:inline">
            {categoryLabel}
          </span>
          <span
            className={`hidden font-mono text-[10px] font-semibold md:inline ${
              activeOnChart ? "text-emerald-400" : "text-zinc-500"
            }`}
          >
            {activeOnChart
              ? `Activo en ${formatMarketPair(symbol)}`
              : `Arrastra a ${formatMarketPair(symbol)} para aplicar`}
          </span>
          {dirty && (
            <span className="font-mono text-[10px] text-gold">· Sin guardar</span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {canEdit && !blocked && (
            <button
              type="button"
              disabled={!dirty}
              onClick={() => onSaveSource(draft)}
              className="rounded-lg bg-gold px-2.5 py-1 text-[11px] font-bold text-black transition hover:bg-gold-light disabled:opacity-35"
              title="Guardar cambios (Ctrl+S)"
            >
              Guardar
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="rounded-md px-2 py-1 text-[11px] font-semibold text-zinc-400 transition hover:bg-white/[0.06] hover:text-white"
            title={expanded ? "Reducir panel" : "Expandir panel"}
          >
            {expanded ? "Reducir" : "Expandir"}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex h-6 w-6 items-center justify-center rounded-md text-sm text-zinc-400 transition hover:bg-white/[0.06] hover:text-white"
            aria-label="Cerrar código fuente"
            title="Cerrar (Esc)"
          >
            ×
          </button>
        </div>
      </div>

      {error && (
        <div className="shrink-0 border-b border-red-500/25 bg-red-500/10 px-4 py-1.5 font-mono text-[11px] text-red-300">
          Error en script: {error}
        </div>
      )}

      {/* Code editor body with line numbers */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden pb-9">
        <div
          ref={lineNumRef}
          aria-hidden="true"
          className="w-11 shrink-0 select-none overflow-hidden border-r border-white/[0.07] bg-[#090a0f] py-3 pr-2.5 text-right font-mono text-[11px] leading-5 text-zinc-600"
        >
          {Array.from({ length: lineCount }, (_, i) => (
            <div key={i + 1}>{i + 1}</div>
          ))}
        </div>

        <textarea
          value={draft}
          readOnly={!canEdit || blocked}
          spellCheck={false}
          onChange={(e) => setDraft(e.target.value)}
          onScroll={(e) => {
            if (lineNumRef.current) {
              lineNumRef.current.scrollTop = e.currentTarget.scrollTop;
            }
          }}
          className="min-h-0 flex-1 resize-none overflow-y-auto scrollbar-none bg-transparent px-4 py-3 font-mono text-xs leading-5 text-zinc-200 outline-none selection:bg-gold/25"
        />
      </div>
    </div>
  );
}
