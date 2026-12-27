"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { resolveConfirm, subscribeConfirm, type ConfirmRequest } from "@/lib/confirm";

export default function ConfirmHost() {
  const [mounted, setMounted] = useState(false);
  const [req, setReq] = useState<ConfirmRequest | null>(null);

  useEffect(() => {
    setMounted(true);
    return subscribeConfirm(setReq);
  }, []);

  useEffect(() => {
    if (!req) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") resolveConfirm(false);
      else if (e.key === "Enter") resolveConfirm(true);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [req]);

  if (!mounted || !req) return null;

  const isDanger = req.tone === "danger";

  return createPortal(
    <div
      className="fixed inset-0 z-[140] flex items-center justify-center bg-black/70 px-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) resolveConfirm(false);
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="orion-confirm-title"
        aria-describedby="orion-confirm-msg"
        className={`animate-orion-toast-in relative w-full max-w-[360px] overflow-hidden rounded-2xl border bg-[#07090f]/96 p-5 shadow-[0_24px_70px_rgba(0,0,0,0.88)] backdrop-blur-2xl ${
          isDanger ? "border-red-500/25" : "border-gold/25"
        }`}
      >
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent ${
            isDanger ? "via-red-500/75" : "via-gold/80"
          } to-transparent`}
        />

        <div className="flex items-start gap-3">
          <span
            className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
              isDanger
                ? "bg-red-500/15 text-red-400 ring-1 ring-red-500/30"
                : "bg-gold/15 text-gold-light ring-1 ring-gold/30"
            }`}
          >
            {isDanger ? (
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                />
              </svg>
            ) : (
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
            )}
          </span>

          <div className="min-w-0 flex-1">
            <h3
              id="orion-confirm-title"
              className={`font-mono text-[11px] font-bold uppercase tracking-[0.18em] ${
                isDanger ? "text-red-400" : "text-gold-light"
              }`}
            >
              {req.title}
            </h3>
            <p id="orion-confirm-msg" className="mt-1.5 text-xs leading-relaxed text-zinc-300">
              {req.message}
            </p>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2.5 border-t border-white/[0.07] pt-3.5">
          <button
            type="button"
            onClick={() => resolveConfirm(false)}
            className="rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2 text-xs font-semibold text-zinc-300 transition hover:border-white/25 hover:text-white"
          >
            {req.cancelLabel}
          </button>
          <button
            type="button"
            autoFocus
            onClick={() => resolveConfirm(true)}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
              isDanger
                ? "bg-red-500 text-white shadow-[0_0_20px_rgba(239,68,68,0.28)] hover:bg-red-400"
                : "bg-gold text-black shadow-[0_0_20px_rgba(20,184,166,0.3)] hover:bg-gold-light"
            }`}
          >
            {req.confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
