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
          <rect x="3" y="3" width="6" height="6" rx="1.5" />
          <rect x="15" y="3" width="6" height="6" rx="1.5" />
          <rect x="9" y="15" width="6" height="6" rx="1.5" />
          <path d="M6 9v2.5a1.5 1.5 0 0 0 1.5 1.5h9a1.5 1.5 0 0 0 1.5-1.5V9" />
          <path d="M12 13v2" />
        </Svg>
      );
    case "lucy":
      return (
        <Svg className={className}>
          <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z" />
          <path d="M19 3v3M17.5 4.5h3" />
          <path d="M5 17v2.5M3.75 18.25h2.5" />
        </Svg>
      );
    case "market":
      return (
        <Svg className={className}>
          <path d="M6 4v3M6 15v5" />
          <rect x="4.25" y="7" width="3.5" height="8" rx="1" />
          <path d="M12 3v3M12 13v7" />
          <rect x="10.25" y="6" width="3.5" height="7" rx="1" />
          <path d="M18 6v4M18 17v3" />
          <rect x="16.25" y="10" width="3.5" height="7" rx="1" />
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
          <path d="M3 12h3l2.5-6 4 12 2.5-6h6" />
          <circle cx="19" cy="12" r="1.5" />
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
    case "monitor":
      return (
        <Svg className={className}>
          <rect x="2" y="3" width="20" height="14" rx="2" />
          <path d="M8 21h8M12 17v4" />
        </Svg>
      );
    case "chart":
      return (
        <Svg className={className}>
          <path d="M3 3v18h18" />
          <path d="M18 17V9M13 17V5M8 17v-3" />
        </Svg>
      );
    case "bolt":
      return (
        <Svg className={className}>
          <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
        </Svg>
      );
    case "speaker":
      return (
        <Svg className={className}>
          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
          <path d="M15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14" />
        </Svg>
      );
    case "speaker-mute":
      return (
        <Svg className={className}>
          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
          <line x1="23" y1="9" x2="17" y2="15" />
          <line x1="17" y1="9" x2="23" y2="15" />
        </Svg>
      );
    case "calculator":
      return (
        <Svg className={className}>
          <rect x="4" y="2" width="16" height="20" rx="2" />
          <line x1="8" y1="6" x2="16" y2="6" />
          <line x1="16" y1="14" x2="16" y2="18" />
          <path d="M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M8 18h.01M12 18h.01" />
        </Svg>
      );
    case "target":
      return (
        <Svg className={className}>
          <circle cx="12" cy="12" r="10" />
          <circle cx="12" cy="12" r="6" />
          <circle cx="12" cy="12" r="2" />
        </Svg>
      );
    case "check":
      return (
        <Svg className={className}>
          <polyline points="20 6 9 17 4 12" />
        </Svg>
      );
    case "lock":
      return (
        <Svg className={className}>
          <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </Svg>
      );
    case "eye":
      return (
        <Svg className={className}>
          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
          <circle cx="12" cy="12" r="3" />
        </Svg>
      );
    case "eye-off":
      return (
        <Svg className={className}>
          <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
          <line x1="1" y1="1" x2="23" y2="23" />
        </Svg>
      );
    case "flame":
      return (
        <Svg className={className}>
          <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z" />
        </Svg>
      );
    case "diamond":
      return (
        <Svg className={className}>
          <path d="M6 3h12l4 7-10 11L2 10l4-7z" />
          <path d="M2 10h20M12 21L8 10M12 21l4-11M8 10l4-7 4 7" />
        </Svg>
      );
    case "gamepad":
      return (
        <Svg className={className}>
          <line x1="6" y1="12" x2="10" y2="12" />
          <line x1="8" y1="10" x2="8" y2="14" />
          <line x1="15" y1="13" x2="15.01" y2="13" />
          <line x1="18" y1="11" x2="18.01" y2="11" />
          <rect x="2" y="6" width="20" height="12" rx="2" />
        </Svg>
      );
    case "briefcase":
      return (
        <Svg className={className}>
          <rect x="2" y="7" width="20" height="14" rx="2" ry="2" />
          <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
        </Svg>
      );
    case "dashboard":
      return (
        <Svg className={className}>
          <rect x="3" y="3" width="8" height="10" rx="2" />
          <rect x="14" y="3" width="7" height="6" rx="2" />
          <rect x="14" y="12" width="7" height="9" rx="2" />
          <rect x="3" y="16" width="8" height="5" rx="2" />
        </Svg>
      );
    case "signal":
      return (
        <Svg className={className}>
          <circle cx="12" cy="12" r="2.2" />
          <path d="M16.2 7.8a6 6 0 0 1 0 8.4" />
          <path d="M7.8 16.2a6 6 0 0 1 0-8.4" />
          <path d="M19.1 4.9a10 10 0 0 1 0 14.2" />
          <path d="M4.9 19.1a10 10 0 0 1 0-14.2" />
        </Svg>
      );
    case "plug":
      return (
        <Svg className={className}>
          <path d="M10 13a5 5 0 0 0 7.07 0l2.12-2.12a5 5 0 0 0-7.07-7.07L10.7 5.23" />
          <path d="M14 11a5 5 0 0 0-7.07 0L4.8 13.12a5 5 0 0 0 7.07 7.07l1.42-1.42" />
        </Svg>
      );
    case "subscription":
      return (
        <Svg className={className}>
          <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
          <path d="M2.5 10h19" />
          <path d="M6.5 15h4" />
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
