"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import StarfieldBackground from "@/components/StarfieldBackground";
import OrionMark from "@/components/OrionMark";
import { SPATIAL_EASE, SPATIAL_SPRING } from "@/components/MotionPrimitives";

interface AuthSpatialShellProps {
  mode: "login" | "register" | "recovery";
  heading?: string;
  maxWidthClass?: string;
  children: ReactNode;
}

export default function AuthSpatialShell({
  mode,
  heading,
  maxWidthClass = "max-w-[340px]",
  children,
}: AuthSpatialShellProps) {
  const reduced = useReducedMotion();

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-black px-5 py-10 text-white">
      <StarfieldBackground />

      {/* Viñeta OLED atmosférica */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[1]"
        style={{
          background:
            "radial-gradient(circle at 50% 36%, rgba(20,184,166,0.09) 0%, rgba(0,0,0,0.45) 48%, rgba(0,0,0,0.92) 100%)",
        }}
      />

      {/* Resplandor ambiental suave */}
      {!reduced && (
        <motion.div
          aria-hidden="true"
          animate={{
            opacity: [0.18, 0.34, 0.18],
            scale: [0.96, 1.06, 0.96],
          }}
          transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
          className="pointer-events-none fixed top-[16%] left-1/2 z-[1] h-[300px] w-[420px] -translate-x-1/2 rounded-full bg-teal-500/15 blur-[130px]"
        />
      )}

      {/* Contenido flotante directo sobre el espacio OLED (sin cajas extra) */}
      <motion.div
        initial={reduced ? { opacity: 0 } : { opacity: 0, y: 20, filter: "blur(6px)" }}
        animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0, filter: "blur(0px)" }}
        transition={{ duration: 0.48, ease: SPATIAL_EASE }}
        className={`relative z-10 flex w-full ${maxWidthClass} flex-col items-center gap-7`}
      >
        {/* Logo transparente flotando libre sin contenedor */}
        <Link href="/" className="group relative flex flex-col items-center gap-2.5 text-center">
          <motion.span
            aria-hidden="true"
            animate={
              reduced
                ? undefined
                : { opacity: [0.35, 0.65, 0.35], scale: [0.94, 1.06, 0.94] }
            }
            transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
            className="pointer-events-none absolute top-1 h-24 w-24 rounded-full bg-teal-400/20 blur-2xl"
          />

          <motion.div
            initial={reduced ? false : { opacity: 0, scale: 0.86 }}
            animate={
              reduced
                ? { opacity: 1, scale: 1 }
                : { opacity: 1, scale: 1, y: [0, -4, 0] }
            }
            transition={
              reduced
                ? { duration: 0.2 }
                : {
                    opacity: { duration: 0.45, ease: SPATIAL_EASE },
                    scale: SPATIAL_SPRING,
                    y: { duration: 5.2, repeat: Infinity, ease: "easeInOut" },
                  }
            }
            whileHover={reduced ? undefined : { scale: 1.05 }}
          >
            <OrionMark className="h-[92px] w-[92px] drop-shadow-[0_0_24px_rgba(20,184,166,0.38)]" />
          </motion.div>

          <span className="text-base font-light tracking-[0.38em] text-teal-300/95">
            ORION
          </span>

          {heading && (
            <h1 className="mt-1 text-lg font-light tracking-tight text-white/90">
              {heading}
            </h1>
          )}
        </Link>

        {/* Formulario limpio sin tarjeta exterior */}
        <div className="w-full space-y-5">
          {mode !== "recovery" && (
            <div className="relative flex border-b border-white/[0.08]">
              <Link
                href="/"
                className={`relative flex-1 pb-2.5 text-center text-xs transition-colors ${
                  mode === "login"
                    ? "font-medium text-white"
                    : "font-light text-white/45 hover:text-white/80"
                }`}
              >
                Iniciar sesión
                {mode === "login" && (
                  <motion.span
                    layoutId="orion-auth-tab-line"
                    transition={SPATIAL_SPRING}
                    className="absolute inset-x-4 -bottom-px h-[2px] rounded-full bg-gradient-to-r from-teal-300 via-teal-400 to-cyan-300 shadow-[0_0_12px_rgba(20,184,166,0.75)]"
                  />
                )}
              </Link>

              <Link
                href="/register"
                className={`relative flex-1 pb-2.5 text-center text-xs transition-colors ${
                  mode === "register"
                    ? "font-medium text-white"
                    : "font-light text-white/45 hover:text-white/80"
                }`}
              >
                Registrarse
                {mode === "register" && (
                  <motion.span
                    layoutId="orion-auth-tab-line"
                    transition={SPATIAL_SPRING}
                    className="absolute inset-x-4 -bottom-px h-[2px] rounded-full bg-gradient-to-r from-teal-300 via-teal-400 to-cyan-300 shadow-[0_0_12px_rgba(20,184,166,0.75)]"
                  />
                )}
              </Link>
            </div>
          )}

          {children}
        </div>

        <p className="text-[10px] font-light tracking-wider text-white/25">
          &copy; {new Date().getFullYear()} Orion
        </p>
      </motion.div>
    </div>
  );
}
