"use client";

import { useEffect, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { SPATIAL_EASE, SPATIAL_SPRING } from "@/components/MotionPrimitives";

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

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5">
          {/* Backdrop OLED Glass */}
          <motion.button
            type="button"
            aria-label="Cerrar modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: SPATIAL_EASE }}
            className="absolute inset-0 bg-black/82 backdrop-blur-md"
            onClick={onClose}
          />

          {/* Modal Dialog Box — Spatial Dark Glass */}
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={
              reduced
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.95, y: 14, filter: "blur(6px)" }
            }
            animate={
              reduced
                ? { opacity: 1 }
                : { opacity: 1, scale: 1, y: 0, filter: "blur(0px)" }
            }
            exit={
              reduced
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.97, y: 8, filter: "blur(4px)" }
            }
            transition={reduced ? { duration: 0.15 } : SPATIAL_SPRING}
            className={`relative z-10 w-full overflow-hidden rounded-[24px] border border-white/12 bg-[#0a0a0a]/95 shadow-[0_32px_90px_rgba(0,0,0,0.92)] backdrop-blur-3xl ${
              wide ? "max-w-xl" : "max-w-lg"
            } ${className || ""}`}
          >
            {/* Línea superior luminosa 1px */}
            <span
              aria-hidden="true"
              className="orion-hairline pointer-events-none absolute inset-x-10 top-0 h-px opacity-80"
            />

            {/* Header */}
            <div className="flex items-center justify-between gap-3 border-b border-white/[0.07] bg-white/[0.02] px-6 py-4">
              <div className="min-w-0">
                <h3 className="text-base font-semibold tracking-tight text-white">{title}</h3>
                {subtitle && <p className="mt-0.5 text-xs text-zinc-400">{subtitle}</p>}
              </div>
              <motion.button
                type="button"
                whileHover={{ scale: 1.06 }}
                whileTap={{ scale: 0.92 }}
                onClick={onClose}
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.03] text-zinc-400 transition hover:border-white/20 hover:bg-white/[0.08] hover:text-white"
                aria-label="Cerrar"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </motion.button>
            </div>

            {/* Content */}
            <div className="max-h-[min(85vh,44rem)] overflow-y-auto p-6">
              {children}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
