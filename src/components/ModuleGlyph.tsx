import type { ReactNode } from "react";

type GlyphProps = {
  id: string;
  className?: string;
};

function Svg({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className || "h-5 w-5"}
      aria-hidden
    >
      {children}
    </svg>
  );
}

export function ModuleGlyph({ id, className }: GlyphProps) {
  switch (id) {
    case "trading":
      return (
        <Svg className={className}>
          <path d="M4 14l5-5 4 4 7-7" />
          <path d="M14 6h6v6" />
        </Svg>
      );
    case "worker":
      return (
        <Svg className={className}>
          <circle cx="12" cy="12" r="3" />
          <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" />
        </Svg>
      );
    case "lucy":
      return (
        <Svg className={className}>
          <path d="M12 4a6 6 0 00-6 6c0 2.2 1.2 4.1 3 5.2V18h6v-2.8c1.8-1.1 3-3 3-5.2a6 6 0 00-6-6z" />
          <path d="M10 21h4" />
        </Svg>
      );
    case "market":
      return (
        <Svg className={className}>
          <path d="M4 19V9l5 4 4-7 7 8" />
          <path d="M4 19h16" />
        </Svg>
      );
    case "mt5":
      return (
        <Svg className={className}>
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="M7 10h3M7 14h10" />
        </Svg>
      );
    case "indicators":
      return (
        <Svg className={className}>
          <path d="M4 16c2-6 4-6 6 0s4 6 6 0 4-6 6 0" />
        </Svg>
      );
    case "accounts":
      return (
        <Svg className={className}>
          <rect x="3" y="7" width="18" height="12" rx="2" />
          <path d="M7 7V5h10v2M8 13h3M15 13h1" />
        </Svg>
      );
    case "jupiter":
      return (
        <Svg className={className}>
          <circle cx="12" cy="12" r="7" />
          <ellipse cx="12" cy="12" rx="11" ry="4" />
        </Svg>
      );
    case "binance":
      return (
        <Svg className={className}>
          <path d="M12 3l3 3-3 3-3-3 3-3zM5 10l3 3-3 3-3-3 3-3zM19 10l3 3-3 3-3-3 3-3zM12 17l3 3-3 3-3-3 3-3z" />
        </Svg>
      );
    case "bybit":
      return (
        <Svg className={className}>
          <circle cx="12" cy="12" r="8" />
          <path d="M8 12h8M12 8v8" />
        </Svg>
      );
    case "database":
      return (
        <Svg className={className}>
          <ellipse cx="12" cy="6" rx="7" ry="3" />
          <path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6" />
        </Svg>
      );
    case "firebase":
      return (
        <Svg className={className}>
          <path d="M5 18L8 6l4 8 3-5 4 9H5z" />
        </Svg>
      );
    case "wallet":
      return (
        <Svg className={className}>
          <rect x="3" y="7" width="18" height="12" rx="2" />
          <path d="M16 13h2M3 10h18" />
        </Svg>
      );
    case "user":
      return (
        <Svg className={className}>
          <circle cx="12" cy="8" r="3.2" />
          <path d="M5 19c1.4-3.2 3.8-5 7-5s5.6 1.8 7 5" />
        </Svg>
      );
    case "search":
      return (
        <Svg className={className}>
          <circle cx="11" cy="11" r="6" />
          <path d="M20 20l-3.5-3.5" />
        </Svg>
      );
    case "admin":
      return (
        <Svg className={className}>
          <path d="M12 3l7 4v5c0 4.2-2.8 7.8-7 9-4.2-1.2-7-4.8-7-9V7l7-4z" />
        </Svg>
      );
    case "settings":
      return (
        <Svg className={className}>
          <circle cx="12" cy="12" r="3" />
          <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" />
        </Svg>
      );
    case "logout":
      return (
        <Svg className={className}>
          <path d="M10 7V5a2 2 0 012-2h7v18h-7a2 2 0 01-2-2v-2" />
          <path d="M4 12h11M12 8l4 4-4 4" />
        </Svg>
      );
    case "phantom":
      return (
        <Svg className={className}>
          <path d="M5 15c0-4.4 3.1-8 7-8s7 3.6 7 8c0 2-1 3.5-2.4 4.2-.6.3-1.1-.2-1-1V16c0-2-1.6-3.5-3.6-3.5S8 14 8 16v2.2c.1.8-.4 1.3-1 1C6 18.5 5 17 5 15z" />
        </Svg>
      );
    case "solflare":
      return (
        <Svg className={className}>
          <circle cx="12" cy="12" r="3.5" />
          <path d="M12 3v2.5M12 18.5V21M4.9 6.5l1.8 1.8M17.3 15.7l1.8 1.8M3 12h2.5M18.5 12H21M4.9 17.5l1.8-1.8M17.3 8.3l1.8-1.8" />
        </Svg>
      );
    default:
      return (
        <Svg className={className}>
          <rect x="5" y="5" width="14" height="14" rx="3" />
        </Svg>
      );
  }
}

export function moduleKind(id: string): "onchain" | "cex" | "core" {
  if (id === "jupiter" || id === "wallet") return "onchain";
  if (id === "mt5" || id === "accounts" || id === "binance" || id === "bybit") return "cex";
  return "core";
}
