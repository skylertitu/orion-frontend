"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { clearSession, displayName, getUser } from "@/lib/auth";
import { canAccessPath, deskNavHrefs, PLAN_LABELS, userPlan } from "@/lib/plans";
import { isStaff, isSuperAdmin } from "@/lib/roles";
import { getLocale, setLocale, subscribeLocale, t, type AppLocale, type LocaleKey } from "@/lib/locale";
import { ModuleGlyph } from "@/components/ModuleGlyph";
import NetworkStatusBadge from "@/components/NetworkStatusBadge";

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
  const [dockOpen, setDockOpen] = useState(false);
  const [rightOpen, setRightOpen] = useState(false);
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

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
    const offLocale = subscribeLocale(() => setLocaleState(getLocale()));
    return () => {
      offLocale();
    };
  }, []);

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

  function requestLogout() {
    setRightOpen(false);
    setLogoutModalOpen(true);
  }

  async function confirmLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await api.auth.logout().catch(() => undefined);
    } finally {
      clearSession();
      setLogoutModalOpen(false);
      setLoggingOut(false);
      router.replace("/");
    }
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
                    ? "border-gold/70 bg-gradient-to-b from-gold/25 to-gold/10 text-gold shadow-[0_0_26px_rgba(20,184,166,0.34),inset_0_1px_0_rgba(255,255,255,0.2)]"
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

          {/* Controles rápidos (Latencia desplegable sin recortes, REAL, Operar) */}
          <div className="space-y-2.5 py-3.5">
            <NetworkStatusBadge
              variant="inline"
              rightSlot={
                <span className="rounded-md border border-gold/25 bg-gold/12 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-gold-light">
                  Real
                </span>
              }
            />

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
            {canAccessPath(user, "/tesoreria") && (
              <DrawerLink
                href="/tesoreria"
                icon="wallet"
                label="Tesorería"
                active={pathname === "/tesoreria"}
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
            onClick={requestLogout}
            className="mt-2.5 flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-medium text-red-400 transition hover:bg-red-500/10"
          >
            <ModuleGlyph id="logout" className="h-4 w-4" />
            {t("navSalida", locale)}
          </button>
        </aside>
      </div>

      {/* Modal propio de confirmación de cierre de sesión */}
      {logoutModalOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[150] flex items-center justify-center bg-black/70 px-4 backdrop-blur-sm"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget && !loggingOut) setLogoutModalOpen(false);
            }}
          >
            <div
              role="alertdialog"
              aria-modal="true"
              className="animate-orion-toast-in relative w-full max-w-[350px] overflow-hidden rounded-2xl border border-red-500/25 bg-[#07090f]/96 p-5 shadow-[0_24px_70px_rgba(0,0,0,0.88)] backdrop-blur-2xl"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-red-500/75 to-transparent"
              />
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-red-500/15 text-red-400 ring-1 ring-red-500/30">
                  <ModuleGlyph id="logout" className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-red-400">
                    Cerrar sesión
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">
                    ¿Seguro que deseas salir de tu sesión en Orion?
                  </p>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-end gap-2.5 border-t border-white/[0.07] pt-3.5">
                <button
                  type="button"
                  disabled={loggingOut}
                  onClick={() => setLogoutModalOpen(false)}
                  className="rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2 text-xs font-semibold text-zinc-300 transition hover:border-white/25 hover:text-white disabled:opacity-40"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={loggingOut}
                  onClick={() => void confirmLogout()}
                  className="rounded-xl bg-red-500 px-4 py-2 text-xs font-bold text-white shadow-[0_0_20px_rgba(239,68,68,0.28)] transition hover:bg-red-400 disabled:opacity-50"
                >
                  {loggingOut ? "Saliendo..." : "Salir"}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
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
