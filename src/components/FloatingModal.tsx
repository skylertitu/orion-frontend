"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { SPATIAL_EASE } from "@/components/MotionPrimitives";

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
  const reduced = useReducedMotion();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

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

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-hidden p-3 sm:p-5">
          {/* Backdrop OLED Glass */}
          <motion.button
            type="button"
            aria-label="Cerrar modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: SPATIAL_EASE }}
            className="fixed inset-0 bg-black/82 backdrop-blur-md"
            onClick={onClose}
          />

          {/* Modal Dialog Box — Fijo y centrado en el viewport sin desplazarse */}
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.16, ease: SPATIAL_EASE }}
            className={`relative z-10 flex max-h-[86vh] w-full flex-col overflow-hidden rounded-[24px] border border-white/12 bg-[#0a0a0a]/96 shadow-[0_32px_90px_rgba(0,0,0,0.92)] backdrop-blur-3xl ${
              wide ? "max-w-xl" : "max-w-lg"
            } ${className || ""}`}
          >
            {/* Línea superior luminosa 1px */}
            <span
              aria-hidden="true"
              className="orion-hairline pointer-events-none absolute inset-x-10 top-0 h-px opacity-80"
            />

            {/* Header fijo */}
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/[0.07] bg-white/[0.02] px-6 py-4">
              <div className="min-w-0">
                <h3 className="text-base font-semibold tracking-tight text-white">{title}</h3>
                {subtitle && <p className="mt-0.5 text-xs text-zinc-400">{subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.03] text-zinc-400 transition hover:border-white/20 hover:bg-white/[0.08] hover:text-white"
                aria-label="Cerrar"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Contenido con scroll interno limpio */}
            <div className="min-h-0 flex-1 overflow-y-auto p-6">
              {children}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
