"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { clearSession, displayName, getUser } from "@/lib/auth";
import { canAccessPath, deskNavHrefs, PLAN_LABELS, userPlan } from "@/lib/plans";
import { isStaff, isSuperAdmin } from "@/lib/roles";
import { getLocale, setLocale, subscribeLocale, t, type AppLocale, type LocaleKey } from "@/lib/locale";
import { getDeskMode, setDeskMode, subscribeUiPrefs, type DeskMode } from "@/lib/uiPrefs";
import { ModuleGlyph } from "@/components/ModuleGlyph";
import { toast } from "@/lib/toast";

const NAV: Array<{ href: string; label: string; i18n?: LocaleKey }> = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/mercado", label: "Mercados", i18n: "navMercado" },
  { href: "/lucy", label: "Lucy IA" },
  { href: "/indicadores", label: "Indicadores", i18n: "navIndicadores" },
  { href: "/senales", label: "Señales", i18n: "navSenales" },
  { href: "/estrategias", label: "Estrategias" },
];

export default function DeskTopbar() {
  const pathname = usePathname();
  const router = useRouter();
  const user = getUser();
  const [locale, setLocaleState] = useState<AppLocale>("es");
  const [deskMode, setDeskModeState] = useState<DeskMode>("demo");
  const [menuOpen, setMenuOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const userRef = useRef<HTMLDivElement>(null);
  const isAdmin = isStaff(user);
  const isSuper = isSuperAdmin(user);
  const plan = userPlan(user);
  const name = displayName(user);
  const roleLabel = isSuper ? "Superadmin" : isAdmin ? "Admin" : plan ? PLAN_LABELS[plan] : "Trader";
  const operateHref = canAccessPath(user, "/trading") ? "/trading" : "/mercado";

  useEffect(() => {
    setLocaleState(setLocale(getLocale()));
    setDeskModeState(getDeskMode());
    const offLocale = subscribeLocale(() => setLocaleState(getLocale()));
    const offPrefs = subscribeUiPrefs(() => setDeskModeState(getDeskMode()));
    return () => {
      offLocale();
      offPrefs();
    };
  }, []);

  useEffect(() => {
    setMenuOpen(false);
    setUserOpen(false);
    setSearchOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!userOpen) return;
    function onDoc(e: MouseEvent) {
      if (!userRef.current?.contains(e.target as Node)) setUserOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [userOpen]);

  const links = NAV.filter((link) => deskNavHrefs(user).includes(link.href) && canAccessPath(user, link.href));

  function switchDeskMode(next: DeskMode) {
    if (next === deskMode) return;
    if (next === "live") {
      const ok = window.confirm(
        "¿Pasar a modo operativo REAL?\nLas órdenes podrán ir a cuentas LIVE y mover dinero de verdad. Empieza en DEMO si estás probando."
      );
      if (!ok) return;
    }
    setDeskModeState(setDeskMode(next));
    toast.info(next === "live" ? "Modo REAL activo" : "Modo DEMO activo");
  }

  function onSearch(e: FormEvent) {
    e.preventDefault();
    const q = query.trim();
    router.push(q ? `/mercado?q=${encodeURIComponent(q)}` : "/mercado");
  }

  async function logout() {
    if (!window.confirm("¿Seguro que deseas salir de la sesión?")) return;
    await api.auth.logout();
    clearSession();
    router.replace("/");
  }

  return (
    <header className="relative z-50 shrink-0 border-b border-white/10 bg-black/15 px-4 backdrop-blur-xl sm:px-6">
      <div className="flex h-14 items-center gap-6">
        <Link href="/mercado" className="flex shrink-0 items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gold text-[11px] font-black text-black">
            OR
          </span>
          <span className="hidden text-[15px] font-semibold tracking-tight text-white sm:block">Orion</span>
        </Link>

        <nav className="hidden min-w-0 flex-1 items-center gap-1 lg:flex">
          {links.map((link) => {
            const active = pathname === link.href || (link.href === "/mercado" && pathname.startsWith("/mercado"));
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`px-3 py-1 text-[13px] transition ${
                  active ? "text-white" : "text-white/55 hover:text-white"
                }`}
              >
                {link.i18n ? t(link.i18n, locale) : link.label}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          {searchOpen ? (
            <form onSubmit={onSearch} className="hidden md:block">
              <input
                autoFocus
                type="search"
                name="orion-symbol-search"
                autoComplete="off"
                placeholder="Buscar símbolo"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onBlur={() => {
                  if (!query) setSearchOpen(false);
                }}
                className="h-9 w-48 rounded-full border border-white/15 bg-white/5 px-3 text-xs text-white outline-none placeholder:text-white/35 focus:border-gold/40"
              />
            </form>
          ) : (
            <button
              type="button"
              aria-label="Buscar"
              onClick={() => setSearchOpen(true)}
              className="hidden h-9 w-9 items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white md:flex"
            >
              <ModuleGlyph id="search" className="h-4 w-4" />
            </button>
          )}

          <div className="hidden items-center gap-2 sm:flex" title="Modo del desk">
            <button
              type="button"
              onClick={() => switchDeskMode("demo")}
              className={`text-[11px] uppercase tracking-wide ${
                deskMode === "demo" ? "text-gold" : "text-white/35 hover:text-white"
              }`}
            >
              Demo
            </button>
            <span className="text-white/20">/</span>
            <button
              type="button"
              onClick={() => switchDeskMode("live")}
              className={`text-[11px] uppercase tracking-wide ${
                deskMode === "live" ? "text-red-300" : "text-white/35 hover:text-white"
              }`}
            >
              Real
            </button>
          </div>

          <Link
            href={operateHref}
            className="hidden h-9 items-center rounded-full bg-gold px-4 text-[12px] font-semibold text-black hover:bg-gold-light sm:inline-flex"
          >
            Operar
          </Link>

          <div ref={userRef} className="relative">
            <button
              type="button"
              aria-label="Cuenta"
              onClick={() => setUserOpen((v) => !v)}
              className={`flex h-9 w-9 items-center justify-center rounded-full border transition ${
                userOpen
                  ? "border-gold/50 bg-gold/15 text-gold"
                  : "border-white/15 bg-white/5 text-white/80 hover:border-white/30 hover:text-white"
              }`}
            >
              <ModuleGlyph id="user" className="h-4 w-4" />
            </button>
            {userOpen && (
              <div className="absolute right-0 top-[calc(100%+10px)] z-50 w-60 overflow-hidden rounded-2xl border border-white/10 bg-black/70 py-2 shadow-none backdrop-blur-xl">
                <div className="px-4 pb-3 pt-1">
                  <p className="truncate text-sm font-semibold text-white">{name}</p>
                  <p className="mt-0.5 text-[11px] tracking-wide text-gold">{roleLabel}</p>
                </div>
                <div className="mx-3 h-px bg-white/10" />
                {canAccessPath(user, "/cuentas") && (
                  <DropdownLink href="/cuentas" icon="accounts" label={t("navCuentas", locale)} />
                )}
                {isAdmin && <DropdownLink href="/admin" icon="admin" label="Página de admin" />}
                {isSuper && <DropdownLink href="/superadmin" icon="admin" label="Superadmin" />}
                <DropdownLink href="/perfil" icon="user" label={t("navPerfil", locale)} />
                <DropdownLink href="/planes" icon="admin" label="Planes" />
                <DropdownLink href="/ajustes" icon="settings" label={t("navPreferencias", locale)} />
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="mt-1 flex w-full items-center gap-2.5 px-4 py-2 text-left text-[13px] text-red-400 hover:bg-white/5"
                >
                  <ModuleGlyph id="logout" className="h-3.5 w-3.5" />
                  {t("navSalida", locale)}
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            aria-label="Menú"
            onClick={() => setMenuOpen((v) => !v)}
            className="flex h-9 w-9 items-center justify-center rounded-full text-white lg:hidden"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="border-t border-white/10 py-2 lg:hidden">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`block px-2 py-2.5 text-sm ${pathname === link.href ? "text-gold" : "text-white/80"}`}
            >
              {link.i18n ? t(link.i18n, locale) : link.label}
            </Link>
          ))}
          {canAccessPath(user, "/cuentas") && (
            <Link href="/cuentas" className="block px-2 py-2.5 text-sm text-white/80">
              {t("navCuentas", locale)}
            </Link>
          )}
          {isAdmin && (
            <Link href="/admin" className="block px-2 py-2.5 text-sm text-white/80">
              Página de admin
            </Link>
          )}
        </div>
      )}
    </header>
  );
}

function DropdownLink({ href, icon, label }: { href: string; icon: string; label: string }) {
  return (
    <Link
      href={href}
      className="flex items-center gap-2.5 px-4 py-2 text-[13px] text-white/80 hover:bg-white/5 hover:text-white"
    >
      <ModuleGlyph id={icon} className="h-3.5 w-3.5 text-white/50" />
      {label}
    </Link>
  );
}
