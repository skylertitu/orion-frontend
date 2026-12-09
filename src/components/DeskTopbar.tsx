"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { clearSession, displayName, getUser } from "@/lib/auth";
import { canAccessPath, deskNavHrefs, PLAN_LABELS, userPlan } from "@/lib/plans";
import { isStaff, isSuperAdmin } from "@/lib/roles";
import { getLocale, setLocale, subscribeLocale, t, type AppLocale, type LocaleKey } from "@/lib/locale";
import { getEffectiveDeskMode, setDeskMode, subscribeUiPrefs, type DeskMode } from "@/lib/uiPrefs";
import { ModuleGlyph } from "@/components/ModuleGlyph";
import NetworkStatusBadge from "@/components/NetworkStatusBadge";
import { toast } from "@/lib/toast";

const NAV: Array<{ href: string; label: string; icon: string; i18n?: LocaleKey }> = [
  { href: "/dashboard", label: "Dashboard", icon: "dashboard" },
  { href: "/mercado", label: "Mercados", icon: "market", i18n: "navMercado" },
  { href: "/cuentas", label: "Conexiones", icon: "plug" },
  { href: "/lucy", label: "Lucy IA", icon: "lucy" },
  { href: "/indicadores", label: "Indicadores", icon: "indicators", i18n: "navIndicadores" },
  { href: "/senales", label: "Señales", icon: "signal", i18n: "navSenales" },
  { href: "/estrategias", label: "Estrategias", icon: "worker" },
];

export default function DeskTopbar() {
  const pathname = usePathname();
  const router = useRouter();
  const user = getUser();
  const [locale, setLocaleState] = useState<AppLocale>("es");
  const [deskMode, setDeskModeState] = useState<DeskMode>("demo");
  const [dockOpen, setDockOpen] = useState(false);
  const [rightOpen, setRightOpen] = useState(false);

  const dockRef = useRef<HTMLDivElement>(null);
  const rightRef = useRef<HTMLDivElement>(null);

  const isAdmin = isStaff(user);
  const isSuper = isSuperAdmin(user);
  const plan = userPlan(user);
  const name = displayName(user);
  const roleLabel = isSuper ? "Superadmin" : isAdmin ? "Admin" : plan ? PLAN_LABELS[plan] : "Trader";
  const operateHref = canAccessPath(user, "/trading") ? "/trading" : "/mercado";

  useEffect(() => {
    setLocaleState(setLocale(getLocale()));
    setDeskModeState(getEffectiveDeskMode(isAdmin));
    const offLocale = subscribeLocale(() => setLocaleState(getLocale()));
    const offPrefs = subscribeUiPrefs(() => setDeskModeState(getEffectiveDeskMode(isAdmin)));
    return () => {
      offLocale();
      offPrefs();
    };
  }, [isAdmin]);

  useEffect(() => {
    setDockOpen(false);
    setRightOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!dockOpen && !rightOpen) return;
    function onDoc(e: MouseEvent) {
      const target = e.target as Node;
      if (dockOpen && !dockRef.current?.contains(target)) setDockOpen(false);
      if (rightOpen && !rightRef.current?.contains(target)) setRightOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setDockOpen(false);
        setRightOpen(false);
      }
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [dockOpen, rightOpen]);

  const links = NAV.filter((link) => deskNavHrefs(user).includes(link.href) && canAccessPath(user, link.href));

  async function switchDeskMode(next: DeskMode) {
    if (!isAdmin) return;
    if (next === deskMode) return;
    if (next === "live") {
      const ok = window.confirm(
        "¿Pasar a modo operativo REAL?\nLas órdenes irán a tus cuentas LIVE conectadas y el modo REAL quedará activado."
      );
      if (!ok) return;
    }
    const saved = setDeskMode(next);
    setDeskModeState(saved);

    // Sincronizar cuentas conectadas del admin con el modo elegido (si tiene credenciales para LIVE o volviendo a DEMO)
    if (user?.id) {
      try {
        const listRes = await api.brokerAccounts.list();
        if (listRes.success && Array.isArray(listRes.data)) {
          await Promise.allSettled(
            listRes.data
              .filter((acc) => (acc.executionMode || "demo") !== next)
              .map((acc) => api.brokerAccounts.setMode(user.id, acc.id, next))
          );
        }
      } catch {
        /* mantener preferencia de deskMode guardada */
      }
    }

    toast.info(next === "live" ? "Modo REAL activado" : "Modo DEMO activado");
  }

  async function logout() {
    if (!window.confirm("¿Seguro que deseas salir de la sesión?")) return;
    await api.auth.logout();
    clearSession();
    router.replace("/");
  }

  return (
    <>
      {/* 1. Menú inferior desplegable en forma de burbujas con solo íconos */}
      <div
        ref={dockRef}
        className="pointer-events-none fixed bottom-3 left-1/2 z-[90] flex -translate-x-1/2 flex-col items-center gap-2.5"
      >
        <nav
          aria-label="Navegación principal"
          aria-hidden={!dockOpen}
          className={`flex items-center gap-2.5 px-2 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            dockOpen
              ? "pointer-events-auto translate-y-0 scale-100 opacity-100"
              : "pointer-events-none translate-y-4 scale-90 opacity-0"
          }`}
        >
          {links.map((link, idx) => {
            const active =
              pathname === link.href || (link.href === "/mercado" && pathname.startsWith("/mercado"));
            const label = link.i18n ? t(link.i18n, locale) : link.label;
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-label={label}
                title={label}
                style={{
                  transitionDelay: dockOpen ? `${idx * 28}ms` : "0ms",
                }}
                className={`group relative flex h-12 w-12 items-center justify-center rounded-full border backdrop-blur-xl transition-all duration-250 hover:-translate-y-1.5 hover:scale-110 ${
                  active
                    ? "border-gold/70 bg-gradient-to-b from-gold/25 to-gold/10 text-gold shadow-[0_0_26px_rgba(212,175,55,0.34),inset_0_1px_0_rgba(255,255,255,0.2)]"
                    : "border-white/12 bg-gradient-to-b from-white/[0.07] to-[#080a10]/92 text-white/75 shadow-[0_12px_28px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.08)] hover:border-gold/45 hover:text-gold"
                }`}
              >
                <ModuleGlyph id={link.icon} className="h-5 w-5" />
                <span className="pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-white/10 bg-[#0a0d14]/95 px-2.5 py-1 text-[10px] font-medium tracking-wide text-white opacity-0 shadow-lg backdrop-blur-md transition-all duration-150 group-hover:-translate-y-0.5 group-hover:opacity-100">
                  {label}
                </span>
              </Link>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          aria-expanded={dockOpen}
          aria-label={dockOpen ? "Ocultar menú" : "Desplegar menú"}
          className={`pointer-events-auto flex h-8 w-14 items-center justify-center rounded-full border backdrop-blur-xl shadow-[0_8px_24px_rgba(0,0,0,0.7)] transition-all duration-200 hover:scale-105 ${
            dockOpen
              ? "border-gold/50 bg-gold/15 text-gold"
              : "border-white/12 bg-[#0a0d14]/88 text-white/70 hover:border-white/25 hover:text-white"
          }`}
        >
          <svg
            className={`h-4 w-4 transition-transform duration-300 ${dockOpen ? "rotate-180" : ""}`}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M18 15l-6-6-6 6" />
          </svg>
        </button>
      </div>

      {/* 2. Panel desplegable desde la derecha con flecha (Perfil, Configuración y controles rápidos) */}
      <div
        ref={rightRef}
        className={`fixed right-0 top-1/2 z-[95] flex -translate-y-1/2 items-center transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          rightOpen ? "translate-x-0" : "translate-x-[272px]"
        }`}
      >
        <button
          type="button"
          onClick={() => setRightOpen((v) => !v)}
          aria-expanded={rightOpen}
          aria-label={rightOpen ? "Ocultar perfil y configuración" : "Desplegar perfil y configuración"}
          className={`flex h-14 w-8 shrink-0 items-center justify-center rounded-l-2xl border border-r-0 backdrop-blur-xl shadow-[-8px_0_28px_rgba(0,0,0,0.7)] transition-colors ${
            rightOpen
              ? "border-gold/45 bg-[#0a0d14]/95 text-gold"
              : "border-white/12 bg-[#0a0d14]/88 text-white/70 hover:border-gold/40 hover:text-gold"
          }`}
        >
          <svg
            className={`h-4 w-4 transition-transform duration-300 ${rightOpen ? "rotate-180" : ""}`}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </button>

        <aside
          aria-label="Perfil y configuración"
          aria-hidden={!rightOpen}
          className="w-[272px] max-h-[88dvh] overflow-y-auto scrollbar-none rounded-l-3xl border border-r-0 border-white/12 bg-[#080a10]/94 p-4 shadow-[-20px_0_60px_rgba(0,0,0,0.85)] backdrop-blur-2xl"
        >
          {/* Identidad de usuario */}
          <div className="flex items-center gap-3 pb-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.05] text-gold">
              <ModuleGlyph id="user" className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-white">{name}</p>
              <p className="mt-0.5 text-[11px] font-medium tracking-wide text-gold">{roleLabel}</p>
            </div>
          </div>

          <div className="h-px bg-white/10" />

          {/* Controles rápidos (Latencia, DEMO/REAL, Operar) */}
          <div className="space-y-2.5 py-3.5">
            <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.02] px-2.5 py-2">
              <NetworkStatusBadge />

              {isAdmin ? (
                <div className="flex items-center gap-1.5" title="Modo del desk (solo Admin)">
                  <button
                    type="button"
                    onClick={() => void switchDeskMode("demo")}
                    className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide transition ${
                      deskMode === "demo" ? "bg-gold/15 text-gold" : "text-white/40 hover:text-white"
                    }`}
                  >
                    Demo
                  </button>
                  <span className="text-white/20">/</span>
                  <button
                    type="button"
                    onClick={() => void switchDeskMode("live")}
                    className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide transition ${
                      deskMode === "live" ? "bg-red-500/20 text-red-300" : "text-white/40 hover:text-white"
                    }`}
                  >
                    Real
                  </button>
                </div>
              ) : (
                <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                  Real
                </span>
              )}
            </div>

            <Link
              href={operateHref}
              onClick={() => setRightOpen(false)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gold py-2.5 text-xs font-bold text-black shadow-lg shadow-gold/20 transition hover:bg-gold-light"
            >
              <ModuleGlyph id="trading" className="h-3.5 w-3.5" />
              Operar
            </Link>
          </div>

          <div className="h-px bg-white/10" />

          {/* Enlaces de perfil y configuración */}
          <div className="space-y-0.5 py-2.5">
            {canAccessPath(user, "/cuentas") && (
              <DrawerLink
                href="/cuentas"
                icon="accounts"
                label={t("navCuentas", locale)}
                active={pathname === "/cuentas"}
                onClick={() => setRightOpen(false)}
              />
            )}
            {isAdmin && (
              <DrawerLink
                href="/admin"
                icon="admin"
                label="Página de admin"
                active={pathname === "/admin"}
                onClick={() => setRightOpen(false)}
              />
            )}
            {isSuper && (
              <DrawerLink
                href="/superadmin"
                icon="admin"
                label="Superadmin"
                active={pathname === "/superadmin"}
                onClick={() => setRightOpen(false)}
              />
            )}
            <DrawerLink
              href="/perfil"
              icon="user"
              label={t("navPerfil", locale)}
              active={pathname === "/perfil"}
              onClick={() => setRightOpen(false)}
            />
            <DrawerLink
              href="/suscripcion"
              icon="subscription"
              label="Suscripción"
              active={pathname === "/suscripcion"}
              onClick={() => setRightOpen(false)}
            />
            <DrawerLink
              href="/planes"
              icon="diamond"
              label="Planes"
              active={pathname === "/planes"}
              onClick={() => setRightOpen(false)}
            />
            <DrawerLink
              href="/ajustes"
              icon="settings"
              label={t("navPreferencias", locale)}
              active={pathname === "/ajustes"}
              onClick={() => setRightOpen(false)}
            />
          </div>

          <div className="h-px bg-white/10" />

          <button
            type="button"
            onClick={() => void logout()}
            className="mt-2.5 flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-medium text-red-400 transition hover:bg-red-500/10"
          >
            <ModuleGlyph id="logout" className="h-4 w-4" />
            {t("navSalida", locale)}
          </button>
        </aside>
      </div>
    </>
  );
}

function DrawerLink({
  href,
  icon,
  label,
  active,
  onClick,
}: {
  href: string;
  icon: string;
  label: string;
  active?: boolean;
  onClick?: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] transition ${
        active
          ? "bg-gold/12 font-semibold text-gold"
          : "text-white/75 hover:bg-white/[0.05] hover:text-white"
      }`}
    >
      <ModuleGlyph id={icon} className={`h-4 w-4 ${active ? "text-gold" : "text-white/45"}`} />
      {label}
    </Link>
  );
}
