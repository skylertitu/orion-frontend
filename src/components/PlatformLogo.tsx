"use client";

import React from "react";

interface PlatformLogoProps {
  id: string;
  className?: string;
}

/**
 * Iconos vectoriales ligeros (inline SVG, cero peticiones externas)
 * para brokers, plataformas de trading y canales de señales.
 */
export function PlatformLogo({ id, className = "h-5 w-5" }: PlatformLogoProps) {
  switch (id.toLowerCase()) {
    case "binance":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 2.25 6.45 7.8l2.06 2.06L12 6.37l3.49 3.49 2.06-2.06L12 2.25Z" />
          <path d="M4.31 9.94 2.25 12l2.06 2.06L6.37 12 4.31 9.94Z" />
          <path d="M12 9.94 9.94 12 12 14.06 14.06 12 12 9.94Z" />
          <path d="M19.69 9.94 17.63 12l2.06 2.06L21.75 12l-2.06-2.06Z" />
          <path d="M12 17.63 8.51 14.14 6.45 16.2 12 21.75l5.55-5.55-2.06-2.06L12 17.63Z" />
        </svg>
      );

    case "mt5":
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          {/* Anillo orbital tri-segmento estilo MetaTrader 5 */}
          <path
            d="M12 2.6a9.4 9.4 0 0 1 8.15 4.7"
            stroke="#34d399"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <path
            d="M20.7 13.8a9.4 9.4 0 0 1-11.2 7.25"
            stroke="#38bdf8"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <path
            d="M4.55 17.6A9.4 9.4 0 0 1 7.6 3.7"
            stroke="#fbbf24"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          {/* Barras de cotización + marca central */}
          <rect x="7.5" y="12.5" width="2.1" height="4.5" rx="0.8" fill="#34d399" />
          <rect x="11" y="9.5" width="2.1" height="7.5" rx="0.8" fill="#38bdf8" />
          <rect x="14.5" y="7" width="2.1" height="10" rx="0.8" fill="#fbbf24" />
        </svg>
      );

    case "bybit":
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          {/* Marca geométrica Bybit con barra acento inclinada */}
          <path
            d="M4 5.5h5.6c2.25 0 3.7 1.15 3.7 2.95 0 1.25-.72 2.18-1.85 2.58 1.4.35 2.25 1.38 2.25 2.82 0 2.02-1.6 3.4-4.05 3.4H4V5.5Zm3.1 4.65h2.05c.82 0 1.32-.4 1.32-1.08 0-.68-.5-1.07-1.32-1.07H7.1v2.15Zm0 4.6h2.3c.95 0 1.48-.44 1.48-1.2 0-.74-.53-1.18-1.48-1.18H7.1v2.38Z"
            fill="currentColor"
          />
          <path
            d="M17.2 4.5h3.1l-1.9 13.75h-3.1L17.2 4.5Z"
            fill="#f59e0b"
          />
        </svg>
      );

    case "tradingview":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          {/* Marca icónica TradingView: barra T izquierda, punto y diagonal */}
          <path d="M2.5 7.5h7.3v9.5H6.5v-6.4h-4V7.5Z" />
          <circle cx="13.2" cy="9.2" r="2.05" />
          <path d="M16.9 7.5h3.6L16.3 17h-3.6l4.2-9.5Z" />
        </svg>
      );

    case "discord":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M19.73 4.87A18.2 18.2 0 0 0 15.25 3.5a12.5 12.5 0 0 0-.58 1.19 16.8 16.8 0 0 0-5.34 0 12.5 12.5 0 0 0-.58-1.19 18.1 18.1 0 0 0-4.48 1.37C1.45 9.1.68 13.23 1.06 17.3a18.4 18.4 0 0 0 5.5 2.77c.44-.6.83-1.24 1.17-1.92-.64-.24-1.26-.54-1.84-.89.15-.11.3-.23.45-.35 3.55 1.66 7.4 1.66 10.92 0 .15.12.3.24.45.35-.58.35-1.2.65-1.85.89.34.68.73 1.32 1.17 1.92a18.3 18.3 0 0 0 5.51-2.77c.45-4.72-.77-8.82-2.81-12.43ZM8.42 14.8c-1.08 0-1.96-.99-1.96-2.2s.87-2.2 1.96-2.2c1.1 0 1.98.99 1.96 2.2 0 1.21-.87 2.2-1.96 2.2Zm7.16 0c-1.08 0-1.96-.99-1.96-2.2s.87-2.2 1.96-2.2c1.1 0 1.98.99 1.96 2.2 0 1.21-.86 2.2-1.96 2.2Z" />
        </svg>
      );

    case "whatsapp":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12.03 2C6.51 2 2.02 6.48 2.02 12c0 1.96.57 3.86 1.64 5.49L2 22l4.66-1.58A9.97 9.97 0 0 0 12.03 22C17.54 22 22 17.52 22 12S17.54 2 12.03 2Zm0 18.18c-1.66 0-3.27-.48-4.66-1.39l-.33-.21-2.76.94.92-2.69-.23-.35A8.17 8.17 0 0 1 3.85 12c0-4.51 3.67-8.18 8.18-8.18 4.5 0 8.17 3.67 8.17 8.18 0 4.51-3.67 8.18-8.17 8.18Zm4.48-6.12c-.25-.12-1.45-.72-1.68-.8-.22-.08-.39-.12-.55.12-.16.25-.63.8-.78.96-.14.17-.29.19-.53.06-.25-.12-1.04-.38-1.98-1.22-.73-.65-1.22-1.46-1.37-1.7-.14-.25-.02-.38.11-.5.11-.11.25-.29.37-.43.12-.14.16-.25.24-.41.08-.17.04-.31-.02-.43-.06-.12-.55-1.33-.76-1.82-.2-.48-.4-.41-.55-.42h-.47c-.16 0-.43.06-.66.31-.22.25-.86.84-.86 2.05s.88 2.38 1 2.54c.12.17 1.73 2.65 4.2 3.71.59.25 1.05.41 1.4.52.59.19 1.13.16 1.55.1.47-.07 1.45-.59 1.66-1.17.2-.57.2-1.06.14-1.17-.06-.1-.22-.16-.47-.29Z" />
        </svg>
      );

    case "twitter":
    case "x":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231 5.451-6.231Zm-1.161 17.52h1.833L7.084 4.126H5.117L17.083 19.77Z" />
        </svg>
      );

    case "telegram":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M21.42 4.35a1.25 1.25 0 0 0-1.3-.18L3.16 10.9a1.2 1.2 0 0 0 .06 2.26l4.23 1.38 1.65 5.04a1.05 1.05 0 0 0 1.76.4l2.45-2.55 4.24 3.12a1.25 1.25 0 0 0 1.96-.75l2.58-14.12a1.25 1.25 0 0 0-.67-1.33Zm-3.27 3.63-7.55 6.84-.3 3.18-1.2-3.7 9.05-6.32Z" />
        </svg>
      );

    case "slack":
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M6.2 14.4a1.9 1.9 0 1 1-1.9-1.9h1.9v1.9Zm.96 0a1.9 1.9 0 1 1 3.8 0v4.75a1.9 1.9 0 1 1-3.8 0V14.4Z"
            fill="#E01E5A"
          />
          <path
            d="M9.06 6.2a1.9 1.9 0 1 1 1.9-1.9v1.9H9.06Zm0 .96a1.9 1.9 0 1 1 0 3.8H4.3a1.9 1.9 0 1 1 0-3.8h4.76Z"
            fill="#36C5F0"
          />
          <path
            d="M17.26 9.06a1.9 1.9 0 1 1 1.9 1.9h-1.9v-1.9Zm-.96 0a1.9 1.9 0 1 1-3.8 0V4.3a1.9 1.9 0 1 1 3.8 0v4.76Z"
            fill="#2EB67D"
          />
          <path
            d="M14.4 17.26a1.9 1.9 0 1 1-1.9 1.9v-1.9h1.9Zm0-.96a1.9 1.9 0 1 1 0-3.8h4.75a1.9 1.9 0 1 1 0 3.8H14.4Z"
            fill="#ECB22E"
          />
        </svg>
      );

    case "custom_webhook":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M18 16.98h-5.99c-1.1 0-1.95.94-2.48 1.9A4 4 0 0 1 2 17c.01-.7.2-1.4.57-2" />
          <path d="m6 17 3.13-5.78c.53-.97.1-2.18-.5-3.1a4 4 0 1 1 6.89-4.06" />
          <path d="m12 6 3.13 5.73C15.66 12.7 16.9 13 18 13a4 4 0 0 1 0 8" />
        </svg>
      );

    case "okx":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          {/* Cuadrícula icónica de 5 bloques de OKX */}
          <rect x="3" y="3" width="5.4" height="5.4" rx="1.2" />
          <rect x="15.6" y="3" width="5.4" height="5.4" rx="1.2" />
          <rect x="9.3" y="9.3" width="5.4" height="5.4" rx="1.2" />
          <rect x="3" y="15.6" width="5.4" height="5.4" rx="1.2" />
          <rect x="15.6" y="15.6" width="5.4" height="5.4" rx="1.2" />
        </svg>
      );

    case "oanda":
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          {/* Anillo fluido dual estilo OANDA */}
          <circle cx="12" cy="12" r="8.2" stroke="currentColor" strokeWidth="2.4" strokeOpacity="0.28" />
          <path
            d="M4.6 14.8c2.2-3.4 4.8-5.1 7.4-5.1 2.7 0 5.1 1.7 7.4 5.1"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <circle cx="12" cy="7.2" r="1.9" fill="#34d399" />
        </svg>
      );

    case "ctrader":
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          {/* Marca geométrica en C abierta con acento */}
          <path
            d="M17.8 8.3A7.5 7.5 0 1 0 17.8 15.7"
            stroke="currentColor"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <path
            d="M14.8 10.2a3.7 3.7 0 1 0 0 3.6"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeOpacity="0.55"
          />
          <circle cx="18.2" cy="12" r="1.8" fill="currentColor" />
        </svg>
      );

    case "ibkr":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          {/* Triángulo afilado + punto flotante característico de Interactive Brokers */}
          <path d="M5.5 20 13.8 4v16H5.5Z" />
          <circle cx="17.2" cy="13.2" r="2.6" />
        </svg>
      );

    default:
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="8" />
          <path d="M8.5 13.5 11 11l2 2 3.5-3.5" />
        </svg>
      );
  }
}

export default PlatformLogo;
