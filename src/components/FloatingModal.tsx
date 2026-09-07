"use client";

import { useEffect, type ReactNode } from "react";

export default function FloatingModal({
  open,
  title,
  subtitle,
  onClose,
  children,
  wide,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button type="button" aria-label="Cerrar" className="absolute inset-0 bg-black/70 backdrop-blur-[2px]" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`relative z-10 w-full overflow-hidden border border-white/10 bg-[#0a0a0c] shadow-[0_24px_80px_rgba(0,0,0,0.65)] ${
          wide ? "max-w-lg" : "max-w-md"
        }`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/10 px-5 py-4">
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold tracking-tight text-white">{title}</h3>
            {subtitle && <p className="mt-0.5 text-[12px] text-white/40">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 text-[12px] text-white/40 hover:text-white"
          >
            Cerrar
          </button>
        </div>
        <div className="max-h-[min(70vh,32rem)] overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}
