"use client";

import { useId } from "react";

const CANDLES = [
  { x: 64, top: 122, h: 14, wick: 5 },
  { x: 76, top: 114, h: 15, wick: 6 },
  { x: 88, top: 106, h: 15, wick: 6 },
  { x: 100, top: 98, h: 16, wick: 6 },
  { x: 112, top: 90, h: 16, wick: 6 },
  { x: 124, top: 84, h: 15, wick: 5 },
];

export default function OrionMark({ className = "h-24 w-24" }: { className?: string }) {
  const uid = useId().replace(/:/g, "");
  const gold = `orion-gold-${uid}`;

  return (
    <svg viewBox="0 0 200 180" className={className} role="img" aria-label="Orion">
      <defs>
        <linearGradient id={gold} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#f8ebbc" />
          <stop offset="48%" stopColor="#e4c45a" />
          <stop offset="100%" stopColor="#9a7424" />
        </linearGradient>
      </defs>

      <path
        d="M58 12 L42 58 L26 96 L40 126 L74 150 L100 164 L126 150 L160 126 L174 96 L158 58 L142 12 L120 62 L100 76 L80 62 Z"
        fill="#07080c"
        stroke={`url(#${gold})`}
        strokeWidth="3"
        strokeLinejoin="round"
        strokeLinecap="round"
      />

      <path
        d="M18 88 H40 M160 84 H184 M22 114 H44 M156 118 H182 M78 154 H122 M92 28 H108"
        stroke={`url(#${gold})`}
        strokeWidth="2.4"
        strokeLinecap="square"
      />

      <polyline
        points={CANDLES.map((c) => `${c.x + 3.2},${c.top + 1}`).join(" ")}
        fill="none"
        stroke="#f8ebbc"
        strokeWidth="1.35"
        strokeLinejoin="round"
        strokeLinecap="round"
      />

      {CANDLES.map((c) => (
        <g key={c.x}>
          <line
            x1={c.x + 3.2}
            y1={c.top - c.wick}
            x2={c.x + 3.2}
            y2={c.top + c.h + c.wick * 0.7}
            stroke="#f8ebbc"
            strokeWidth="1.15"
          />
          <rect x={c.x} y={c.top} width="6.4" height={c.h} fill={`url(#${gold})`} />
        </g>
      ))}

      <path d="M140 96 l7 4 -7 4" fill="none" stroke="#f8ebbc" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M36 78 l5 4.5 -5 4.5 -5 -4.5 Z" fill="none" stroke={`url(#${gold})`} strokeWidth="1.4" />
      <circle cx="166" cy="112" r="3.4" fill="none" stroke={`url(#${gold})`} strokeWidth="1.4" />
    </svg>
  );
}
