import { isStaff, isSuperAdmin } from "./roles";

/**
 * Secciones de pago del desk:
 * - free: Mercado + Lucy chat (cupo)
 * - builder: Indicadores
 * - signals: Señales (+ Lucy trading help)
 * - analyst: Trading manual
 */
export const USER_PLANS = ["free", "builder", "signals", "analyst"] as const;
export type UserPlan = (typeof USER_PLANS)[number];

export const DEFAULT_USER_PLAN: UserPlan = "free";

export type PlanCapability =
  | "market"
  | "indicators_library"
  | "indicators_editor"
  | "lucy_chat"
  | "lucy_signals"
  | "lucy_control"
  | "broker_accounts"
  | "manual_orders"
  | "wallets"
  | "jupiter_execute"
  | "strategies_auto";

export const PLAN_LABELS: Record<UserPlan, string> = {
  free: "Gratis",
  builder: "Indicadores",
  signals: "Señales",
  analyst: "Analista",
};

export const PLAN_BLURBS: Record<UserPlan, string> = {
  free: "Mercado y Lucy chat con cupo gratis. Trading con Lucy pide un plan.",
  builder: "Creas y editas indicadores. Incluye Mercado y Lucy chat.",
  signals: "Feed de señales de Lucy y chat sin límite de ayuda.",
  analyst: "Órdenes manuales, estrategias, Jupiter (Solana), brokers y señales.",
};

/** Cupo diario de mensajes Lucy sin plan de señales. */
export const LUCY_FREE_DAILY_MESSAGES = 10;

const PLAN_CAPABILITIES: Record<UserPlan, PlanCapability[]> = {
  free: ["market", "lucy_chat"],
  builder: ["market", "indicators_library", "indicators_editor", "lucy_chat"],
  signals: ["market", "indicators_library", "lucy_chat", "lucy_signals", "broker_accounts", "wallets"],
  analyst: [
    "market",
    "indicators_library",
    "lucy_chat",
    "lucy_signals",
    "broker_accounts",
    "manual_orders",
    "wallets",
    "strategies_auto",
    "jupiter_execute",
  ],
};

const ADMIN_CAPABILITIES: PlanCapability[] = [
  "market",
  "indicators_library",
  "indicators_editor",
  "lucy_chat",
  "lucy_signals",
  "lucy_control",
  "broker_accounts",
  "manual_orders",
  "wallets",
  "jupiter_execute",
  "strategies_auto",
];

type PlanBearer = {
  role?: string;
  plan?: string | null;
} | null | undefined;

export function isUserPlan(value: unknown): value is UserPlan {
  return typeof value === "string" && (USER_PLANS as readonly string[]).includes(value);
}

export function userPlan(user: PlanBearer): UserPlan | null {
  if (!user) return null;
  if (isStaff(user)) return null;
  return isUserPlan(user.plan) ? user.plan : DEFAULT_USER_PLAN;
}

export function hasCapability(user: PlanBearer, capability: PlanCapability): boolean {
  if (!user) return false;
  if (isStaff(user)) return ADMIN_CAPABILITIES.includes(capability);
  const plan = userPlan(user);
  if (!plan) return false;
  return PLAN_CAPABILITIES[plan].includes(capability);
}

/** Lucy puede ayudar en trading (señales / órdenes) solo con plan Señales o Analista (o staff). */
export function canLucyTradeAssist(user: PlanBearer): boolean {
  return hasCapability(user, "lucy_signals") || hasCapability(user, "lucy_control");
}

export function homePath(user: PlanBearer): string {
  return user ? "/mercado" : "/";
}

export function deskNavHrefs(user: PlanBearer): string[] {
  if (!user) return [];
  if (isStaff(user)) {
    return [
      "/dashboard",
      "/mercado",
      "/lucy",
      "/indicadores",
      "/estrategias",
      "/trading",
      "/cuentas",
    ];
  }
  const links = ["/mercado"];
  if (hasCapability(user, "lucy_chat") || hasCapability(user, "lucy_control")) links.push("/lucy");
  if (hasCapability(user, "indicators_library") || hasCapability(user, "indicators_editor")) {
    links.push("/indicadores");
  }
  if (hasCapability(user, "lucy_signals")) links.push("/senales");
  if (hasCapability(user, "strategies_auto")) links.push("/estrategias");
  links.push("/cuentas");
  return links;
}

export function deskMenuHrefs(user: PlanBearer): string[] {
  if (!user) return [];
  const base = hasCapability(user, "wallets") ? [...deskNavHrefs(user), "/tesoreria"] : deskNavHrefs(user);
  if (isSuperAdmin(user)) {
    return [...base, "/admin", "/superadmin", "/suscripcion", "/planes", "/ajustes", "/perfil"];
  }
  if (isStaff(user)) {
    return [...base, "/admin", "/suscripcion", "/planes", "/ajustes", "/perfil"];
  }
  return [...base, "/suscripcion", "/planes", "/ajustes", "/perfil"];
}

export function canAccessPath(user: PlanBearer, href: string): boolean {
  if (!user) return false;
  if (href === "/perfil" || href === "/ajustes" || href === "/planes" || href === "/suscripcion") return true;
  if (href === "/tesoreria") return hasCapability(user, "wallets");
  if (href === "/dashboard") return isStaff(user);
  if (href === "/admin") return isStaff(user);
  if (href === "/superadmin") return isSuperAdmin(user);
  if (href === "/mercado") return hasCapability(user, "market");
  if (href === "/lucy") {
    return hasCapability(user, "lucy_chat") || hasCapability(user, "lucy_control");
  }
  if (href === "/senales" || href === "/señales") return hasCapability(user, "lucy_signals");
  if (href === "/indicadores") {
    return hasCapability(user, "indicators_library") || hasCapability(user, "indicators_editor");
  }
  if (href === "/estrategias") return hasCapability(user, "strategies_auto");
  if (href === "/trading") {
    return (
      hasCapability(user, "manual_orders") ||
      hasCapability(user, "jupiter_execute") ||
      hasCapability(user, "lucy_control")
    );
  }
  if (href === "/cuentas" || href === "/conexiones") {
    return true;
  }
  return true;
}

export const PLAN_DENIED: Partial<Record<PlanCapability, string>> = {
  wallets: "Conecta Phantom o Solflare desde Tesorería (plan Señales o Analista).",
  lucy_chat: "El chat de Lucy está incluido desde el plan Gratis.",
  lucy_signals:
    "Las señales y la ayuda de trading de Lucy van en el plan Señales o Analista.",
  broker_accounts: "Conecta tu broker desde Cuentas (plan Señales o Analista).",
  manual_orders: "Las órdenes manuales son del plan Analista o del administrador.",
  indicators_editor: "Crear indicadores es del plan Indicadores.",
  indicators_library: "La librería de indicadores es del plan Indicadores, Señales o Analista.",
  strategies_auto: "Las estrategias del worker van en el plan Analista.",
  jupiter_execute: "Jupiter (swap Solana) va en el plan Analista.",
};

export const PLAN_SECTIONS = [
  {
    id: "indicadores" as const,
    title: "Indicadores",
    plan: "builder" as UserPlan,
    blurb: "Librería y editor de indicadores propios.",
  },
  {
    id: "senales" as const,
    title: "Señales",
    plan: "signals" as UserPlan,
    blurb: "Feed de Lucy y ayuda de trading sin cupo.",
  },
  {
    id: "lucy" as const,
    title: "Lucy IA",
    plan: "free" as UserPlan,
    blurb: `Chat gratis (${LUCY_FREE_DAILY_MESSAGES}/día). Trading con Lucy → Señales o Analista.`,
  },
  {
    id: "trading" as const,
    title: "Trading",
    plan: "analyst" as UserPlan,
    blurb: "Órdenes manuales, brokers, estrategias y Jupiter.",
  },
];

/** Orden de planes de menor a mayor (para UI de upgrade). */
export const PLAN_ORDER: UserPlan[] = ["free", "builder", "signals", "analyst"];

export function planRank(plan: UserPlan | null | undefined): number {
  if (!plan) return -1;
  return PLAN_ORDER.indexOf(plan);
}
