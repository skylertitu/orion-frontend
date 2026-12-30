"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { api } from "@/lib/api";
import { getUser, setSession } from "@/lib/auth";
import { homePath } from "@/lib/plans";
import AuthSpatialShell from "@/components/AuthSpatialShell";
import GoogleAuthButton from "@/components/GoogleAuthButton";
import PasswordStrengthHints from "@/components/PasswordStrengthHints";
import { StaggerGroup, StaggerItem, SPATIAL_SPRING } from "@/components/MotionPrimitives";
import { isPasswordStrong, PASSWORD_POLICY_MESSAGE } from "@/lib/passwordPolicy";
import { toast } from "@/lib/toast";

const INPUT_CLASS =
  "w-full rounded-xl border border-white/[0.1] bg-white/[0.03] px-3.5 py-2.5 text-[13px] font-light text-white placeholder-white/25 backdrop-blur-md outline-none transition-all duration-200 hover:border-white/20 focus:border-teal-400/65 focus:bg-white/[0.06] focus:shadow-[0_0_0_3px_rgba(20,184,166,0.12)]";

export default function RegisterPage() {
  const router = useRouter();
  const reduced = useReducedMotion();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const isPasswordValid = isPasswordStrong(password);
  const passwordsMatch = Boolean(password && confirmPassword && password === confirmPassword);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();

    if (!isPasswordValid) {
      toast.error(PASSWORD_POLICY_MESSAGE);
      return;
    }

    if (!passwordsMatch) {
      toast.error("Las contraseñas no coinciden.");
      return;
    }

    if (!termsAccepted) {
      toast.error("Debes aceptar los Términos y Condiciones.");
      return;
    }

    setLoading(true);

    const res = await api.auth.register({
      username: username.trim() || undefined,
      email: email.trim(),
      password,
      firstName: firstName.trim() || undefined,
      lastName: lastName.trim() || undefined,
      termsAccepted,
    });

    if (res.success && res.data) {
      const { token, ...user } = res.data;
      setSession({ user, token }, false);
      toast.success(res.message || "Cuenta creada correctamente");
      router.push(homePath(user));
    } else {
      toast.error(res.error || "Error al registrar usuario");
    }

    setLoading(false);
  }

  const canSubmit = !loading && isPasswordValid && passwordsMatch && termsAccepted;

  return (
    <AuthSpatialShell mode="register" maxWidthClass="max-w-[380px]">
      <form onSubmit={handleSubmit}>
        <StaggerGroup className="space-y-3.5">
          <StaggerItem className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[11px] font-light text-white/50">
                Nombre
              </label>
              <input
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="Carlos"
                autoComplete="given-name"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-light text-white/50">
                Apellidos
              </label>
              <input
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Opcional"
                autoComplete="family-name"
                className={INPUT_CLASS}
              />
            </div>
          </StaggerItem>

          <StaggerItem className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[11px] font-light text-white/50">
                Usuario
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Opcional"
                autoComplete="username"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-light text-white/50">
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
            </div>
          </StaggerItem>

          <StaggerItem>
            <label className="mb-1 block text-[11px] font-light text-white/50">
              Contraseña
            </label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="new-password"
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

          <StaggerItem>
            <label className="mb-1 block text-[11px] font-light text-white/50">
              Confirmar contraseña
            </label>
            <input
              type={showPassword ? "text" : "password"}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="new-password"
              required
              className={`w-full rounded-xl border bg-white/[0.03] px-3.5 py-2.5 text-[13px] font-light text-white placeholder-white/25 backdrop-blur-md outline-none transition-all duration-200 focus:bg-white/[0.06] ${
                confirmPassword && !passwordsMatch
                  ? "border-rose-500/75 focus:border-rose-400"
                  : confirmPassword && passwordsMatch
                    ? "border-emerald-400/50 focus:border-emerald-400/80"
                    : "border-white/[0.1] hover:border-white/20 focus:border-teal-400/65"
              }`}
            />
            {confirmPassword && !passwordsMatch && (
              <span className="mt-1 block text-[11px] text-rose-400">
                Las contraseñas no coinciden
              </span>
            )}
          </StaggerItem>

          <StaggerItem>
            <PasswordStrengthHints password={password} />
          </StaggerItem>

          <StaggerItem className="flex items-center gap-2 pt-0.5">
            <input
              type="checkbox"
              id="terms"
              checked={termsAccepted}
              onChange={(e) => setTermsAccepted(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-white/20 bg-white/[0.04] accent-teal-400"
            />
            <label htmlFor="terms" className="cursor-pointer text-xs font-light text-white/50">
              Acepto los <span className="text-teal-400">Términos</span>
            </label>
          </StaggerItem>

          <StaggerItem className="pt-1">
            <motion.button
              type="submit"
              disabled={!canSubmit}
              whileHover={reduced || !canSubmit ? undefined : { scale: 1.015, y: -1 }}
              whileTap={reduced || !canSubmit ? undefined : { scale: 0.985 }}
              transition={SPATIAL_SPRING}
              className="group relative flex w-full items-center justify-center overflow-hidden rounded-xl bg-gradient-to-r from-teal-300 via-teal-400 to-emerald-400 py-3 text-xs font-semibold text-black shadow-[0_10px_30px_rgba(20,184,166,0.3)] transition-shadow hover:shadow-[0_14px_38px_rgba(20,184,166,0.46)] disabled:opacity-45 disabled:shadow-none"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/35 to-transparent transition-transform duration-700 group-hover:translate-x-full"
              />
              <span className="relative">{loading ? "Creando cuenta..." : "Crear cuenta"}</span>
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
        rememberMe={false}
        onSuccess={() => router.push(homePath(getUser()))}
      />
    </AuthSpatialShell>
  );
}
