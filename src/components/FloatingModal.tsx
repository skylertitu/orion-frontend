"use client";

import { useEffect, type ReactNode } from "react";

export default function FloatingModal({
  open,
  title,
  subtitle,
  onClose,
  children,
  wide,
  className,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
  className?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5">
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Cerrar modal"
        className="absolute inset-0 bg-black/80 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      {/* Modal Dialog Box */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`relative z-10 w-full overflow-hidden rounded-2xl border border-zinc-800 bg-[#0c0d12] shadow-[0_24px_80px_rgba(0,0,0,0.85)] animate-in fade-in zoom-in-95 duration-150 ${
          wide ? "max-w-xl" : "max-w-lg"
        } ${className || ""}`}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-zinc-800/80 px-6 py-4 bg-zinc-950/60">
          <div className="min-w-0">
            <h3 className="text-base font-bold tracking-tight text-white">{title}</h3>
            {subtitle && <p className="mt-0.5 text-xs text-zinc-400">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition"
            aria-label="Cerrar"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Content with elegant slim scrollbar */}
        <div className="max-h-[min(85vh,44rem)] overflow-y-auto p-6 [scrollbar-width:thin] [scrollbar-color:#3f3f46_transparent]">
          {children}
        </div>
      </div>
    </div>
  );
}
