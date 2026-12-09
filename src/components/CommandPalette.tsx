"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ALL_ORION_MARKETS, formatMarketPair, type OrionMarket } from "@/lib/markets";
import { setDeskMode } from "@/lib/uiPrefs";
import { getUser } from "@/lib/auth";
import { isStaff } from "@/lib/roles";
import { toast } from "@/lib/toast";

interface ActionItem {
  id: string;
  type: "market" | "nav" | "action";
  title: string;
  subtitle: string;
  badge?: string;
  keywords?: string;
  onSelect: () => void;
}

export function openCommandPalette() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("orion-command-palette-open"));
  }
}

export default function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Escuchar atajo global Cmd+K / Ctrl+K y evento personalizado
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === "Escape" && open) {
        setOpen(false);
      }
    }

    function onCustomOpen() {
      setOpen(true);
    }

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("orion-command-palette-open", onCustomOpen);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("orion-command-palette-open", onCustomOpen);
    };
  }, [open]);

  // Enfocar input al abrir
  useEffect(() => {
    if (open) {
      setQuery("");
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 40);
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = prevOverflow;
      };
    }
  }, [open]);

  // Acciones predeterminadas de navegación y comandos del sistema
  const baseActions = useMemo<ActionItem[]>(() => {
    return [
      {
        id: "nav-trading",
        type: "nav",
        title: "Motor de Trading",
        subtitle: "Terminal de órdenes, ejecución CEX/MT5 y posiciones",
        badge: "Operar",
        keywords: "trading operar ordenes comprar vender posiciones chart",
        onSelect: () => router.push("/trading"),
      },
      {
        id: "nav-mercados",
        type: "nav",
        title: "Mercados & Cotizaciones",
        subtitle: "Explorar precios, tickers en vivo y volúmenes",
        badge: "Explorar",
        keywords: "mercado market tickers precios pares cotizaciones",
        onSelect: () => router.push("/mercado"),
      },
      {
        id: "nav-lucy",
        type: "nav",
        title: "Lucy IA",
        subtitle: "Asistente inteligente de trading y análisis de mercado",
        badge: "IA",
        keywords: "lucy inteligencia artificial señales chat analisis bot",
        onSelect: () => router.push("/lucy"),
      },
      {
        id: "nav-senales",
        type: "nav",
        title: "Señales Cuantitativas",
        subtitle: "Alertas y oportunidades de trading generadas",
        badge: "Señales",
        keywords: "señales alerts triggers oportunidades setup",
        onSelect: () => router.push("/senales"),
      },
      {
        id: "nav-indicadores",
        type: "nav",
        title: "Editor de Indicadores",
        subtitle: "Scripts personalizados y fórmulas técnicas",
        badge: "Code",
        keywords: "indicadores scripts formulas rsi macd ema pinescript",
        onSelect: () => router.push("/indicadores"),
      },
      {
        id: "nav-cuentas",
        type: "nav",
        title: "Conexiones & Cuentas Broker",
        subtitle: "Vincular Binance, Bybit, MetaTrader 5 y Wallets",
        badge: "Conexión",
        keywords: "cuentas brokers api keys binance bybit mt5 metatrader wallet",
        onSelect: () => router.push("/cuentas"),
      },
      ...(isStaff(getUser())
        ? [
            {
              id: "action-desk-demo",
              type: "action" as const,
              title: "Cambiar Desk a Modo DEMO",
              subtitle: "Operaciones simuladas con precios reales (solo Admin)",
              badge: "Demo",
              keywords: "modo demo simulado prueba",
              onSelect: () => {
                setDeskMode("demo");
                toast.info("Desk cambiado a Modo DEMO");
              },
            },
            {
              id: "action-desk-real",
              type: "action" as const,
              title: "Cambiar Desk a Modo REAL",
              subtitle: "Ejecución directa en brokers conectados con fondos reales",
              badge: "Real",
              keywords: "modo real live dinero produccion",
              onSelect: () => {
                const ok = window.confirm(
                  "¿Pasar a modo REAL?\nLas órdenes enviadas moverán fondos en tus cuentas LIVE."
                );
                if (ok) {
                  setDeskMode("live");
                  toast.info("Desk cambiado a Modo REAL");
                }
              },
            },
          ]
        : []),
    ];
  }, [router]);

  // Convertir mercados Orion en elementos buscables
  const marketActions = useMemo<ActionItem[]>(() => {
    return ALL_ORION_MARKETS.map((m: OrionMarket) => {
      const brokerTag = m.brokers.join(", ").toUpperCase();
      return {
        id: `mkt-${m.symbol}`,
        type: "market",
        title: formatMarketPair(m.symbol),
        subtitle: `${m.name} · ${m.category.toUpperCase()} (${brokerTag})`,
        badge: m.category === "crypto" ? "Crypto" : m.category === "forex" ? "FX" : "CFD",
        keywords: `${m.symbol} ${m.name} ${m.base} ${m.quote} ${m.category} ${brokerTag}`,
        onSelect: () => {
          router.push(`/trading?symbol=${m.symbol}`);
        },
      };
    });
  }, [router]);

  // Filtrar según query
  const filtered = useMemo<ActionItem[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      // Mostrar primero acciones principales y los 6 criptos más populares
      return [...baseActions, ...marketActions.slice(0, 6)];
    }

    const matches = (item: ActionItem) => {
      return (
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        (item.keywords && item.keywords.toLowerCase().includes(q))
      );
    };

    const marketsMatched = marketActions.filter(matches);
    const actionsMatched = baseActions.filter(matches);

    return [...marketsMatched, ...actionsMatched].slice(0, 20);
  }, [query, baseActions, marketActions]);

  // Manejo de flechas y selección con teclado
  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % Math.max(1, filtered.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + filtered.length) % Math.max(1, filtered.length));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const item = filtered[selectedIndex];
      if (item) {
        item.onSelect();
        setOpen(false);
      }
    }
  }

  // Auto-scroll para mantener el item seleccionado a la vista
  useEffect(() => {
    const listEl = listRef.current;
    if (!listEl) return;
    const selectedEl = listEl.children[selectedIndex] as HTMLElement | undefined;
    if (selectedEl) {
      selectedEl.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [selectedIndex]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center p-4 pt-16 sm:pt-24">
      {/* Fondo oscuro con blur */}
      <div
        className="fixed inset-0 bg-black/80 backdrop-blur-md transition-opacity"
        onClick={() => setOpen(false)}
      />

      {/* Contenedor principal modal */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Paleta de Comandos de Orion"
        className="relative w-full max-w-xl overflow-hidden rounded-2xl border border-white/15 bg-zinc-950/95 shadow-2xl shadow-black/80 backdrop-blur-2xl transition-all"
        onKeyDown={handleKeyDown}
      >
        {/* Cabecera del buscador */}
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3.5">
          <svg
            className="h-5 w-5 shrink-0 text-gold"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Buscar par (BTC, EURUSD, XAU), módulo o comando..."
            className="w-full bg-transparent text-sm text-white placeholder-white/40 outline-none"
          />
          <kbd className="hidden rounded border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-white/50 sm:inline-block">
            ESC
          </kbd>
        </div>

        {/* Lista de resultados */}
        <div ref={listRef} className="max-h-80 overflow-y-auto p-2 scrollbar-thin scrollbar-thumb-white/10">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-white/40">
              No se encontraron mercados ni acciones para &quot;<span className="text-white">{query}</span>&quot;
            </div>
          ) : (
            filtered.map((item, idx) => {
              const isSelected = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    item.onSelect();
                    setOpen(false);
                  }}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left text-xs transition ${
                    isSelected
                      ? "bg-gold/15 text-white border border-gold/30"
                      : "text-white/70 hover:bg-white/5 border border-transparent"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className={`font-semibold ${isSelected ? "text-gold" : "text-white"}`}>
                        {item.title}
                      </span>
                      {item.badge && (
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                            item.type === "market"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : item.type === "action"
                                ? "bg-amber-500/20 text-amber-300"
                                : "bg-white/10 text-white/60"
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-white/40">{item.subtitle}</p>
                  </div>

                  {isSelected && (
                    <span className="shrink-0 text-[11px] font-semibold text-gold">
                      Enter ↵
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Footer con atajos */}
        <div className="flex items-center justify-between border-t border-white/10 bg-black/40 px-4 py-2 text-[11px] text-white/40">
          <div className="flex items-center gap-3">
            <span>↑↓ Navegar</span>
            <span>↵ Seleccionar</span>
            <span>ESC Salir</span>
          </div>
          <span className="text-gold font-medium">Orion QuickDesk ⌘K</span>
        </div>
      </div>
    </div>
  );
}
