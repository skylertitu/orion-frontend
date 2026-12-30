"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { api } from "@/lib/api";
import { getUser, setSession } from "@/lib/auth";
import { homePath } from "@/lib/plans";
import AuthSpatialShell from "@/components/AuthSpatialShell";
import GoogleAuthButton from "@/components/GoogleAuthButton";
import { StaggerGroup, StaggerItem, SPATIAL_SPRING } from "@/components/MotionPrimitives";
import { toast } from "@/lib/toast";

const INPUT_CLASS =
  "w-full rounded-xl border border-white/[0.1] bg-white/[0.03] px-3.5 py-2.5 text-[13px] font-light text-white placeholder-white/25 backdrop-blur-md outline-none transition-all duration-200 hover:border-white/20 focus:border-teal-400/65 focus:bg-white/[0.06] focus:shadow-[0_0_0_3px_rgba(20,184,166,0.12)]";

export default function LoginPage() {
  const router = useRouter();
  const reduced = useReducedMotion();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);

    const res = await api.auth.login(email, password, rememberMe);

    if (res.success && res.data) {
      const { token, ...user } = res.data;
      setSession({ user, token }, rememberMe);
      toast.success(res.message || "Inicio de sesión exitoso");
      router.push(homePath(user));
    } else {
      toast.error(res.error || "Error al iniciar sesión");
    }

    setLoading(false);
  }

  return (
    <AuthSpatialShell mode="login" maxWidthClass="max-w-[340px]">
      <form onSubmit={handleSubmit}>
        <StaggerGroup className="space-y-4">
          <StaggerItem>
            <label className="mb-1.5 block text-[11px] font-light text-white/50">
              Correo
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="tu@email.com"
              autoComplete="email"
              required
              className={INPUT_CLASS}
            />
          </StaggerItem>

          <StaggerItem>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-[11px] font-light text-white/50">
                Contraseña
              </label>
              <Link
                href="/forgot-password"
                className="text-[11px] font-light text-teal-400/85 transition-colors hover:text-teal-300"
              >
                ¿Olvidaste tu clave?
              </Link>
            </div>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
                required
                className={`${INPUT_CLASS} pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-white/40 transition-colors hover:text-white"
                title={showPassword ? "Ocultar clave" : "Mostrar clave"}
              >
                {showPassword ? (
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M13.875 18.825A10.05 10.05 0 0112 19c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24M1 1l22 22" />
                  </svg>
                ) : (
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                  </svg>
                )}
              </button>
            </div>
          </StaggerItem>

          <StaggerItem className="flex items-center gap-2">
            <input
              type="checkbox"
              id="rememberMe"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-white/20 bg-white/[0.04] accent-teal-400"
            />
            <label htmlFor="rememberMe" className="cursor-pointer text-xs font-light text-white/50">
              Recordarme
            </label>
          </StaggerItem>

          <StaggerItem className="pt-1">
            <motion.button
              type="submit"
              disabled={loading}
              whileHover={reduced || loading ? undefined : { scale: 1.015, y: -1 }}
              whileTap={reduced || loading ? undefined : { scale: 0.985 }}
              transition={SPATIAL_SPRING}
              className="group relative flex w-full items-center justify-center overflow-hidden rounded-xl bg-gradient-to-r from-teal-300 via-teal-400 to-emerald-400 py-3 text-xs font-semibold text-black shadow-[0_10px_30px_rgba(20,184,166,0.32)] transition-shadow hover:shadow-[0_14px_38px_rgba(20,184,166,0.46)] disabled:opacity-50"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/35 to-transparent transition-transform duration-700 group-hover:translate-x-full"
              />
              <span className="relative">{loading ? "Entrando..." : "Entrar"}</span>
            </motion.button>
          </StaggerItem>
        </StaggerGroup>
      </form>

      <div className="flex items-center gap-3">
        <div className="h-px flex-1 bg-white/[0.08]" />
        <span className="text-[10px] text-white/30">o</span>
        <div className="h-px flex-1 bg-white/[0.08]" />
      </div>

      <GoogleAuthButton
        rememberMe={rememberMe}
        onSuccess={() => router.push(homePath(getUser()))}
      />
    </AuthSpatialShell>
  );
}
