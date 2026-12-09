"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getUser } from "@/lib/auth";
import { hasCapability } from "@/lib/plans";
import { isStaff } from "@/lib/roles";
import { api, type InUseIndicator, type PopularIndicator } from "@/lib/api";
import {
  BLANK_SCRIPT,
  DEFAULT_SCRIPTS,
  INDICATOR_CATEGORIES,
  indicatorCategoryLabel,
  newIndicatorScript,
  normalizeIndicatorCategory,
  type IndicatorCategory,
  type IndicatorScript,
} from "@/lib/indicatorScript";
import { hydrateIndicatorScripts, persistIndicatorScripts } from "@/lib/indicatorSync";
import { toast } from "@/lib/toast";
import ModuleGate from "@/components/ModuleGate";
import PlanGate from "@/components/PlanGate";

type SelectionTarget =
  | { kind: "mine"; id: string }
  | { kind: "popular"; hash: string }
  | { kind: "inuse"; key: string };

type Scope = "mine" | "library" | "inuse";

const QUICK_SNIPPETS = [
  { label: "plot()", code: '\nplot(ta.ema(close, 20), { title: "EMA 20", color: "#d4a843" })\n' },
  { label: "ta.rsi()", code: '\nconst r = ta.rsi(close, 14)\nplot(r, { title: "RSI 14", color: "#38bdf8" })\n' },
  { label: "box()", code: '\nbox(time[10], time[0], high[0], low[0], { color: "#d4a843", title: "Zona" })\n' },
  { label: "ray()", code: '\nray(time[10], time[0], close[0], { color: "#10b981", title: "Nivel" })\n' },
];

function fromServer(row: {
  clientId: string;
  name: string;
  source: string;
  enabled: boolean;
  blocked: boolean;
  sourceHash: string;
  category?: IndicatorCategory;
}): IndicatorScript {
  return {
    id: row.clientId,
    name: row.name,
    source: row.source,
    enabled: row.enabled && !row.blocked,
    blocked: row.blocked,
    sourceHash: row.sourceHash,
    category: normalizeIndicatorCategory(row.category, row.name, row.source),
  };
}

function categoryOf(name: string, source: string, category?: IndicatorCategory): IndicatorCategory {
  return normalizeIndicatorCategory(category, name, source);
}

export default function IndicadoresPage() {
  const router = useRouter();
  const user = getUser();
  const isAdmin = isStaff(user);
  const canEdit = hasCapability(user, "indicators_editor");
  const canLibrary = hasCapability(user, "indicators_library");

  const [scripts, setScripts] = useState<IndicatorScript[]>([]);
  const [popular, setPopular] = useState<PopularIndicator[]>([]);
  const [inUse, setInUse] = useState<InUseIndicator[]>([]);
  const [scope, setScope] = useState<Scope>("mine");
  const [filter, setFilter] = useState<IndicatorCategory | "all">("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<SelectionTarget | null>(null);
  const [draftName, setDraftName] = useState("");
  const [draftSource, setDraftSource] = useState("");
  const [draftCategory, setDraftCategory] = useState<IndicatorCategory>("custom");
  const [copied, setCopied] = useState(false);

  const editorRef = useRef<HTMLTextAreaElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!hasCapability(user, "indicators_library") && !hasCapability(user, "indicators_editor")) {
      router.replace("/mercado");
    }
  }, [user, router]);

  const hydrateFromServer = useCallback(async () => {
    const [list, popularRes, inUseRes] = await Promise.all([
      hydrateIndicatorScripts(),
      api.indicators.popular(),
      isAdmin ? api.indicators.inUse() : Promise.resolve({ success: true, data: [] as InUseIndicator[] }),
    ]);
    setScripts(list);
    if (popularRes.success && Array.isArray(popularRes.data)) setPopular(popularRes.data);
    if (inUseRes.success && Array.isArray(inUseRes.data)) setInUse(inUseRes.data);
  }, [isAdmin]);

  useEffect(() => {
    void hydrateFromServer();
  }, [hydrateFromServer]);

  const persist = useCallback((next: IndicatorScript[]) => {
    setScripts(next);
    persistIndicatorScripts(next);
  }, []);

  const libraryPopular = useMemo<PopularIndicator[]>(
    () =>
      popular.length
        ? popular
        : DEFAULT_SCRIPTS.map((script) => ({
            sourceHash: script.id,
            name: script.name,
            source: script.source,
            category: script.category,
            users: 0,
            inUse: 0,
          })),
    [popular]
  );

  const selectedMine = selected?.kind === "mine" ? scripts.find((s) => s.id === selected.id) ?? null : null;
  const selectedPopular =
    selected?.kind === "popular" ? libraryPopular.find((s) => s.sourceHash === selected.hash) ?? null : null;
  const selectedInUse =
    selected?.kind === "inuse" ? inUse.find((s) => `${s.userId}:${s.clientId}` === selected.key) ?? null : null;

  useEffect(() => {
    if (selectedMine) {
      setDraftName(selectedMine.name);
      setDraftSource(selectedMine.source);
      setDraftCategory(categoryOf(selectedMine.name, selectedMine.source, selectedMine.category));
      return;
    }
    if (selectedPopular) {
      setDraftName(selectedPopular.name);
      setDraftSource(selectedPopular.source);
      setDraftCategory(categoryOf(selectedPopular.name, selectedPopular.source, selectedPopular.category));
      return;
    }
    if (selectedInUse) {
      setDraftName(selectedInUse.name);
      setDraftSource(selectedInUse.source);
      setDraftCategory(categoryOf(selectedInUse.name, selectedInUse.source, selectedInUse.category));
    }
  }, [selectedMine?.id, selectedPopular?.sourceHash, selectedInUse?.id]);

  const openMine = useCallback(
    (id: string) => {
      const script = scripts.find((s) => s.id === id);
      if (!script) return;
      setSelected({ kind: "mine", id });
      setDraftName(script.name);
      setDraftSource(script.source);
      setDraftCategory(categoryOf(script.name, script.source, script.category));
    },
    [scripts]
  );

  function createScript() {
    const created = newIndicatorScript({ category: filter === "all" ? "custom" : filter });
    persist([...scripts, created]);
    setScope("mine");
    setSelected({ kind: "mine", id: created.id });
    setDraftName(created.name);
    setDraftSource(created.source);
    setDraftCategory(categoryOf(created.name, created.source, created.category));
    toast.success("Indicador creado");
  }

  function duplicateCurrent() {
    if (!canEdit) return;
    const created = newIndicatorScript({
      name: `${(draftName.trim() || "Indicador")} (copia)`,
      source: draftSource,
      category: draftCategory,
      enabled: false,
    });
    persist([...scripts, created]);
    setScope("mine");
    setSelected({ kind: "mine", id: created.id });
    setDraftName(created.name);
    setDraftSource(created.source);
    setDraftCategory(categoryOf(created.name, created.source, created.category));
    toast.success("Indicador duplicado");
  }

  const saveMineDraft = useCallback(() => {
    if (!selectedMine) return;
    const cleanName = draftName.trim() || selectedMine.name;
    persist(
      scripts.map((s) =>
        s.id === selectedMine.id
          ? {
              ...s,
              name: cleanName,
              source: draftSource,
              category: draftCategory,
            }
          : s
      )
    );
    toast.success("Indicador guardado");
  }, [selectedMine, draftName, draftSource, draftCategory, scripts, persist]);

  const isDirty = useMemo(() => {
    if (!selectedMine) return false;
    return (
      draftName !== selectedMine.name ||
      draftSource !== selectedMine.source ||
      draftCategory !== categoryOf(selectedMine.name, selectedMine.source, selectedMine.category)
    );
  }, [selectedMine, draftName, draftSource, draftCategory]);

  // Atajo Ctrl+S / Cmd+S para guardar en el editor
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        if (selected?.kind === "mine" && canEdit) {
          e.preventDefault();
          saveMineDraft();
        }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selected, canEdit, saveMineDraft]);

  function toggleMine(id: string) {
    const target = scripts.find((s) => s.id === id);
    if (!target || target.blocked) return;
    const nextEnabled = !target.enabled;
    persist(
      scripts.map((s) => (s.id === id ? { ...s, enabled: nextEnabled } : s))
    );
    toast.info(nextEnabled ? `“${target.name}” activado en Mercado` : `“${target.name}” desactivado`);
  }

  function deleteMine(id: string) {
    const target = scripts.find((s) => s.id === id);
    if (!target) return;
    if (!window.confirm(`¿Eliminar “${target.name}”?`)) return;
    persist(scripts.filter((s) => s.id !== id));
    if (selected?.kind === "mine" && selected.id === id) setSelected(null);
    toast.success("Indicador eliminado");
  }

  async function addPopular(item: PopularIndicator) {
    const already = scripts.some((s) => s.sourceHash === item.sourceHash || s.source === item.source);
    if (already) {
      const existing = scripts.find((s) => s.sourceHash === item.sourceHash || s.source === item.source);
      if (existing) {
        setScope("mine");
        openMine(existing.id);
        toast.info("Ya está en tus indicadores");
      }
      return;
    }
    const created = newIndicatorScript({
      name: item.name,
      source: item.source,
      enabled: true,
      category: categoryOf(item.name, item.source, item.category),
      sourceHash: item.sourceHash.length === 64 ? item.sourceHash : undefined,
    });
    const next = [...scripts, created];
    persist(next);
    setScope("mine");
    if (item.sourceHash.length === 64) {
      const cloned = await api.indicators.clone(item.sourceHash);
      if (cloned.success && cloned.data) {
        const fromApi = fromServer(cloned.data);
        persist([...next.filter((s) => s.id !== created.id), fromApi]);
        setSelected({ kind: "mine", id: fromApi.id });
        toast.success(`“${item.name}” añadido a tus indicadores`);
        return;
      }
    }
    setSelected({ kind: "mine", id: created.id });
    toast.success(`“${item.name}” añadido a tus indicadores`);
  }

  async function blockHash(sourceHash: string, name: string, blocked: boolean) {
    if (blocked) await api.indicators.block(sourceHash, name, draftSource);
    else {
      if (!sourceHash || sourceHash.length !== 64) return;
      await api.indicators.unblock(sourceHash);
    }
    persist(
      scripts.map((s) =>
        s.sourceHash === sourceHash || s.source === draftSource
          ? { ...s, blocked, enabled: blocked ? false : s.enabled, sourceHash }
          : s
      )
    );
    toast.info(blocked ? "Indicador bloqueado" : "Indicador desbloqueado");
    void hydrateFromServer();
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(draftSource);
      setCopied(true);
      toast.success("Código copiado");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("No se pudo copiar");
    }
  }

  function insertSnippet(snippet: string) {
    const el = editorRef.current;
    if (!el) {
      setDraftSource((prev) => `${prev}${snippet}`);
      return;
    }
    const start = el.selectionStart ?? draftSource.length;
    const end = el.selectionEnd ?? start;
    const next = `${draftSource.slice(0, start)}${snippet}${draftSource.slice(end)}`;
    setDraftSource(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + snippet.length;
      el.setSelectionRange(pos, pos);
    });
  }

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const match = (name: string, source: string, category?: IndicatorCategory) => {
      const cat = categoryOf(name, source, category);
      if (filter !== "all" && cat !== filter) return false;
      if (!q) return true;
      return name.toLowerCase().includes(q) || indicatorCategoryLabel(cat).toLowerCase().includes(q);
    };

    if (scope === "library") {
      return libraryPopular
        .filter((item) => match(item.name, item.source, item.category))
        .map((item) => ({
          key: `lib-${item.sourceHash}`,
          kind: "popular" as const,
          name: item.name,
          category: categoryOf(item.name, item.source, item.category),
          meta: item.users > 0 ? `${item.users} traders · ${item.inUse} en uso` : "Plantilla Orion",
          active: false,
          blocked: false,
          item,
        }));
    }

    if (scope === "inuse") {
      return inUse
        .filter((row) => match(row.name, row.source, row.category))
        .map((row) => ({
          key: `use-${row.userId}-${row.clientId}`,
          kind: "inuse" as const,
          name: row.name,
          category: categoryOf(row.name, row.source, row.category),
          meta: `@${row.username}${row.userId === user?.id ? " · tú" : ""}`,
          active: !row.blocked,
          blocked: Boolean(row.blocked),
          row,
        }));
    }

    return scripts
      .filter((script) => match(script.name, script.source, script.category))
      .map((script) => ({
        key: `mine-${script.id}`,
        kind: "mine" as const,
        name: script.name,
        category: categoryOf(script.name, script.source, script.category),
        meta: script.blocked ? "Bloqueado" : script.enabled ? "Activo en Mercado" : "Inactivo",
        active: Boolean(script.enabled && !script.blocked),
        blocked: Boolean(script.blocked),
        script,
      }));
  }, [filter, inUse, libraryPopular, query, scope, scripts, user?.id]);

  const categoryCounts = useMemo(() => {
    const pool =
      scope === "library"
        ? libraryPopular.map((i) => categoryOf(i.name, i.source, i.category))
        : scope === "inuse"
          ? inUse.map((i) => categoryOf(i.name, i.source, i.category))
          : scripts.map((i) => categoryOf(i.name, i.source, i.category));
    const counts: Record<string, number> = { all: pool.length };
    for (const cat of INDICATOR_CATEGORIES) counts[cat.id] = pool.filter((c) => c === cat.id).length;
    return counts;
  }, [inUse, libraryPopular, scope, scripts]);

  const activeCount = useMemo(
    () => scripts.filter((s) => s.enabled && !s.blocked).length,
    [scripts]
  );

  const lineCount = useMemo(() => Math.max(1, draftSource.split("\n").length), [draftSource]);

  if (!canLibrary && !canEdit) return null;

  const editorOpen = selected != null;
  const editingMine = selected?.kind === "mine" && canEdit;
  const currentHash =
    selectedMine?.sourceHash || selectedPopular?.sourceHash || selectedInUse?.sourceHash || "";
  const currentBlocked = Boolean(selectedMine?.blocked || selectedInUse?.blocked);

  return (
    <ModuleGate moduleId="indicators">
      <PlanGate capability="indicators_library">
        <div className="mx-auto flex w-full max-w-6xl min-w-0 flex-col space-y-6 pr-4 text-white">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
            <div>
              <div className="flex items-center gap-3">
                <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                  Indicadores
                </h1>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  {activeCount} {activeCount === 1 ? "activo" : "activos"} en Mercado
                </span>
              </div>
              <p className="mt-1 text-xs text-zinc-500">
                {canEdit
                  ? "Crea, edita y activa tus scripts para graficarlos en tiempo real en Mercado."
                  : "Explora la biblioteca y añade indicadores a tu gráfica de Mercado."}
              </p>
            </div>

            <div className="flex items-center gap-3">
              <Link
                href="/mercado"
                className="text-xs font-semibold text-zinc-400 transition hover:text-white"
              >
                Ir a Mercado →
              </Link>
              {canEdit && (
                <button
                  type="button"
                  onClick={createScript}
                  className="rounded-xl bg-gold px-4 py-2 text-xs font-bold text-black transition hover:bg-gold-light"
                >
                  + Nuevo indicador
                </button>
              )}
            </div>
          </div>

          {/* Search + Tabs + Categories */}
          <div className="space-y-3 border-b border-white/[0.08] pb-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-6">
                {(
                  [
                    { id: "mine", label: "Mis indicadores", count: scripts.length },
                    { id: "library", label: "Biblioteca", count: libraryPopular.length },
                    ...(isAdmin ? [{ id: "inuse" as const, label: "En uso", count: inUse.length }] : []),
                  ] as Array<{ id: Scope; label: string; count: number }>
                ).map((tab) => {
                  const active = scope === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setScope(tab.id)}
                      className={`relative flex items-center gap-1.5 pb-1.5 text-xs font-semibold transition ${
                        active ? "text-gold" : "text-zinc-400 hover:text-white"
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span className={`font-mono text-[11px] ${active ? "text-gold/80" : "text-zinc-600"}`}>
                        {tab.count}
                      </span>
                      {active && (
                        <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-gold" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Search Input */}
              <div className="relative w-full sm:w-72">
                <svg
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z"
                  />
                </svg>
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar por nombre o clase..."
                  className="w-full border-b border-white/15 bg-transparent py-1.5 pl-8 pr-7 text-xs text-white outline-none placeholder:text-zinc-500 transition focus:border-gold"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white"
                    aria-label="Limpiar búsqueda"
                  >
                    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                )}
              </div>
            </div>

            {/* Category filter strip */}
            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
              <button
                type="button"
                onClick={() => setFilter("all")}
                className={`transition ${
                  filter === "all" ? "font-semibold text-gold" : "text-zinc-500 hover:text-zinc-200"
                }`}
              >
                Todos <span className="font-mono text-[10px] opacity-70">({categoryCounts.all || 0})</span>
              </button>
              {INDICATOR_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setFilter(cat.id)}
                  className={`transition ${
                    filter === cat.id ? "font-semibold text-gold" : "text-zinc-500 hover:text-zinc-200"
                  }`}
                >
                  {cat.label}{" "}
                  <span className="font-mono text-[10px] opacity-70">({categoryCounts[cat.id] || 0})</span>
                </button>
              ))}
            </div>
          </div>

          {/* Main Split Workspace: List (left) + Integrated Code Editor (right) */}
          <div className={`grid gap-8 ${editorOpen ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,1.45fr)]" : "grid-cols-1"}`}>
            {/* Left Column: Indicator List */}
            <section className="min-w-0">
              {rows.length === 0 ? (
                <div className="py-12 text-center space-y-3">
                  <p className="text-xs text-zinc-500">
                    {scope === "mine"
                      ? "No hay indicadores en esta categoría."
                      : "No hay indicadores disponibles para este filtro."}
                  </p>
                  {scope === "mine" && (
                    <div className="flex items-center justify-center gap-4">
                      {canEdit && (
                        <button
                          type="button"
                          onClick={createScript}
                          className="text-xs font-semibold text-gold hover:underline"
                        >
                          + Crear nuevo indicador
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setScope("library")}
                        className="text-xs font-semibold text-zinc-400 hover:text-white"
                      >
                        Explorar biblioteca
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <ul className="divide-y divide-white/[0.06]">
                  {rows.map((row) => {
                    const isSelected =
                      (row.kind === "mine" && selected?.kind === "mine" && selected.id === row.script.id) ||
                      (row.kind === "popular" && selected?.kind === "popular" && selected.hash === row.item.sourceHash) ||
                      (row.kind === "inuse" &&
                        selected?.kind === "inuse" &&
                        selected.key === `${row.row.userId}:${row.row.clientId}`);

                    const selectRow = () => {
                      if (row.kind === "mine") openMine(row.script.id);
                      else if (row.kind === "popular") {
                        setSelected({ kind: "popular", hash: row.item.sourceHash });
                        setDraftName(row.item.name);
                        setDraftSource(row.item.source);
                        setDraftCategory(row.category);
                      } else {
                        setSelected({ kind: "inuse", key: `${row.row.userId}:${row.row.clientId}` });
                        setDraftName(row.row.name);
                        setDraftSource(row.row.source);
                        setDraftCategory(row.category);
                      }
                    };

                    return (
                      <li
                        key={row.key}
                        onClick={selectRow}
                        className={`group flex cursor-pointer items-center justify-between gap-4 border-l-2 py-3.5 pl-3 pr-2 transition ${
                          isSelected
                            ? "border-gold bg-white/[0.03]"
                            : "border-transparent hover:bg-white/[0.02]"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${
                              row.blocked
                                ? "bg-red-400"
                                : row.active
                                  ? "bg-emerald-400"
                                  : "bg-zinc-600"
                            }`}
                          />
                          <div className="min-w-0">
                            <div
                              className={`truncate text-sm font-semibold transition ${
                                isSelected ? "text-gold" : "text-white group-hover:text-white"
                              }`}
                            >
                              {row.name}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-zinc-500">
                              <span>{indicatorCategoryLabel(row.category)}</span>
                              <span>·</span>
                              <span
                                className={
                                  row.blocked
                                    ? "text-red-400"
                                    : row.active
                                      ? "text-emerald-400"
                                      : "text-zinc-500"
                                }
                              >
                                {row.meta}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div
                          className="flex items-center gap-3 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {row.kind === "mine" && (
                            <>
                              <button
                                type="button"
                                role="switch"
                                aria-checked={row.script.enabled}
                                aria-label={row.script.enabled ? "Desactivar en Mercado" : "Activar en Mercado"}
                                disabled={row.script.blocked}
                                onClick={() => toggleMine(row.script.id)}
                                title={row.script.enabled ? "Activo en Mercado" : "Activar en Mercado"}
                                className={`relative h-5 w-9 rounded-full transition-colors disabled:opacity-30 ${
                                  row.script.enabled ? "bg-emerald-500" : "bg-zinc-700"
                                }`}
                              >
                                <span
                                  className={`block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                                    row.script.enabled ? "translate-x-[18px]" : "translate-x-[3px]"
                                  }`}
                                />
                              </button>
                              <button
                                type="button"
                                onClick={selectRow}
                                className="text-xs font-semibold text-zinc-400 transition hover:text-gold"
                              >
                                {canEdit ? "Editar" : "Ver"}
                              </button>
                            </>
                          )}

                          {row.kind === "popular" && (
                            <button
                              type="button"
                              onClick={() => void addPopular(row.item)}
                              className="rounded-lg border border-gold/30 bg-gold/10 px-2.5 py-1 text-[11px] font-semibold text-gold transition hover:bg-gold/20"
                            >
                              Añadir
                            </button>
                          )}

                          {row.kind === "inuse" && (
                            <button
                              type="button"
                              onClick={selectRow}
                              className="text-xs font-semibold text-zinc-400 transition hover:text-gold"
                            >
                              Ver código
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Right Column: Integrated Clean Code Editor (No overlapping drawer) */}
            {editorOpen && (
              <section className="flex min-w-0 flex-col border-t border-white/10 pt-5 lg:border-l lg:border-t-0 lg:pl-7 lg:pt-0">
                {/* Editor Top Bar */}
                <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] pb-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                      <span>
                        {selectedInUse
                          ? `En uso por @${selectedInUse.username}`
                          : selectedPopular
                            ? "Biblioteca Orion"
                            : editingMine
                              ? "Editor de script"
                              : "Solo lectura"}
                      </span>
                      {isDirty && <span className="text-gold">· Sin guardar</span>}
                    </div>
                    <input
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      readOnly={!editingMine}
                      placeholder="Nombre del indicador"
                      className="mt-1 w-full bg-transparent text-lg font-bold tracking-tight text-white outline-none placeholder:text-zinc-600 focus:text-gold"
                    />
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void copyCode()}
                      className="px-2 py-1 text-[11px] font-medium text-zinc-400 transition hover:text-white"
                      title="Copiar código"
                    >
                      {copied ? "Copiado" : "Copiar"}
                    </button>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={duplicateCurrent}
                        className="px-2 py-1 text-[11px] font-medium text-zinc-400 transition hover:text-white"
                        title="Duplicar como nuevo indicador"
                      >
                        Duplicar
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelected(null)}
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-500 transition hover:bg-white/[0.06] hover:text-white"
                      aria-label="Cerrar editor"
                      title="Cerrar editor"
                    >
                      <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>
                </div>

                {/* Flat Category Selector (No native OS select) */}
                <div className="flex flex-wrap items-center gap-4 border-b border-white/[0.07] py-2.5 text-xs">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    Clase
                  </span>
                  {INDICATOR_CATEGORIES.map((cat) => {
                    const active = draftCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        disabled={!editingMine}
                        onClick={() => setDraftCategory(cat.id)}
                        className={`pb-0.5 text-xs transition disabled:cursor-default ${
                          active
                            ? "border-b border-gold font-semibold text-gold"
                            : "text-zinc-500 hover:text-zinc-200 disabled:hover:text-zinc-500"
                        }`}
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>

                {/* Quick Snippets & Line Count Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 py-2 text-[11px]">
                  <span className="font-mono text-zinc-500">{lineCount} líneas</span>
                  {editingMine && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] uppercase tracking-wider text-zinc-600">Insertar:</span>
                      {QUICK_SNIPPETS.map((sn) => (
                        <button
                          key={sn.label}
                          type="button"
                          onClick={() => insertSnippet(sn.code)}
                          className="font-mono text-[11px] text-zinc-400 transition hover:text-gold"
                        >
                          {sn.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Code Editor Surface with Synchronized Line Numbers */}
                <div className="flex min-h-[380px] flex-1 overflow-hidden rounded-xl border border-white/[0.08] bg-[#06070a] transition focus-within:border-gold/40">
                  <div
                    ref={gutterRef}
                    aria-hidden="true"
                    className="select-none overflow-hidden border-r border-white/[0.06] bg-white/[0.015] px-2.5 py-3 text-right font-mono text-[11px] leading-[1.6] text-zinc-600"
                  >
                    {Array.from({ length: lineCount }, (_, idx) => (
                      <div key={idx}>{idx + 1}</div>
                    ))}
                  </div>
                  <textarea
                    ref={editorRef}
                    value={draftSource}
                    onChange={(e) => setDraftSource(e.target.value)}
                    onScroll={(e) => {
                      if (gutterRef.current) {
                        gutterRef.current.scrollTop = e.currentTarget.scrollTop;
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Tab" && editingMine) {
                        e.preventDefault();
                        const el = e.currentTarget;
                        const start = el.selectionStart;
                        const end = el.selectionEnd;
                        const next = `${draftSource.slice(0, start)}  ${draftSource.slice(end)}`;
                        setDraftSource(next);
                        requestAnimationFrame(() => {
                          el.setSelectionRange(start + 2, start + 2);
                        });
                      }
                    }}
                    readOnly={!editingMine}
                    spellCheck={false}
                    placeholder={BLANK_SCRIPT}
                    className="h-[400px] w-full flex-1 resize-y bg-transparent px-3.5 py-3 font-mono text-[12px] leading-[1.6] text-zinc-200 outline-none placeholder:text-zinc-600"
                  />
                </div>

                {/* Editor Footer Actions */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-3.5">
                  <div className="flex flex-wrap items-center gap-3">
                    {selectedMine && (
                      <button
                        type="button"
                        onClick={() => toggleMine(selectedMine.id)}
                        disabled={selectedMine.blocked}
                        className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-40 ${
                          selectedMine.enabled
                            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20"
                            : "border-white/10 text-zinc-300 hover:border-white/25 hover:text-white"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            selectedMine.enabled ? "bg-emerald-400" : "bg-zinc-500"
                          }`}
                        />
                        <span>{selectedMine.enabled ? "Activo en Mercado" : "Activar en Mercado"}</span>
                      </button>
                    )}

                    {isAdmin && (currentHash || draftSource) && (
                      <button
                        type="button"
                        onClick={() => void blockHash(currentHash, draftName || "Indicador", !currentBlocked)}
                        className="px-2 py-1 text-xs font-medium text-red-400/80 transition hover:text-red-400"
                      >
                        {currentBlocked ? "Desbloquear" : "Bloquear"}
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    {editingMine && selectedMine && (
                      <>
                        <button
                          type="button"
                          onClick={() => deleteMine(selectedMine.id)}
                          className="px-2 py-1 text-xs font-medium text-zinc-500 transition hover:text-red-400"
                        >
                          Eliminar
                        </button>
                        <button
                          type="button"
                          onClick={saveMineDraft}
                          className="rounded-xl bg-gold px-4 py-2 text-xs font-bold text-black transition hover:bg-gold-light"
                        >
                          Guardar cambios
                        </button>
                      </>
                    )}

                    {!editingMine && (selectedPopular || selectedInUse) && (
                      <button
                        type="button"
                        onClick={() =>
                          void addPopular({
                            sourceHash: currentHash || `local_${Date.now()}`,
                            name: draftName,
                            source: draftSource,
                            category: draftCategory,
                            users: selectedPopular?.users || 1,
                            inUse: selectedPopular?.inUse || 1,
                          })
                        }
                        className="rounded-xl bg-gold px-4 py-2 text-xs font-bold text-black transition hover:bg-gold-light"
                      >
                        Añadir a mis indicadores
                      </button>
                    )}
                  </div>
                </div>
              </section>
            )}
          </div>
        </div>
      </PlanGate>
    </ModuleGate>
  );
}
