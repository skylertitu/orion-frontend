"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  confirmPasswordReset,
  signInWithEmailAndPassword,
  verifyPasswordResetCode,
} from "@firebase/auth";
import { api } from "@/lib/api";
import { getFirebaseAuth, isFirebaseConfigured } from "@/lib/firebase";
import { isPasswordStrong, PASSWORD_POLICY_MESSAGE } from "@/lib/passwordPolicy";
import AuthSpatialShell from "@/components/AuthSpatialShell";
import PasswordStrengthHints from "@/components/PasswordStrengthHints";
import { StaggerGroup, StaggerItem, SPATIAL_SPRING } from "@/components/MotionPrimitives";
import { ModuleGlyph } from "@/components/ModuleGlyph";
import { toast } from "@/lib/toast";

const INPUT_CLASS =
  "w-full rounded-xl border border-white/[0.1] bg-white/[0.03] px-3.5 py-2.5 text-[13px] font-light text-white placeholder-white/25 backdrop-blur-md outline-none transition-all duration-200 hover:border-white/20 focus:border-teal-400/65 focus:bg-white/[0.06] focus:shadow-[0_0_0_3px_rgba(20,184,166,0.12)]";

function ResetPasswordForm() {
  const router = useRouter();
  const reduced = useReducedMotion();
  const searchParams = useSearchParams();
  const oobCode = searchParams.get("oobCode");
  const mode = searchParams.get("mode");

  const [token, setToken] = useState("");
  const [emailHint, setEmailHint] = useState("");
  const [oobError, setOobError] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checkingCode, setCheckingCode] = useState(Boolean(oobCode));
  const isPasswordValid = useMemo(() => isPasswordStrong(newPassword), [newPassword]);
  const passwordsMatch = Boolean(newPassword && confirmPassword && newPassword === confirmPassword);

  const isFirebaseReset = Boolean(oobCode && (mode === "resetPassword" || !mode));

  useEffect(() => {
    const queryToken = searchParams.get("token");
    if (queryToken) setToken(queryToken);
  }, [searchParams]);

  useEffect(() => {
    if (!oobCode) {
      setCheckingCode(false);
      return;
    }
    if (!isFirebaseConfigured()) {
      toast.error("Firebase no está configurado. Usa el enlace de Orion.");
      setCheckingCode(false);
      return;
    }

    let cancelled = false;
    setCheckingCode(true);
    verifyPasswordResetCode(getFirebaseAuth(), oobCode)
      .then((email) => {
        if (!cancelled) {
          setEmailHint(email);
          setOobError("");
        }
      })
      .catch(() => {
        if (!cancelled) {
          const msg = "Este enlace expiró. Genera uno nuevo desde Recuperar contraseña.";
          toast.error(msg);
          setOobError(msg);
        }
      })
      .finally(() => {
        if (!cancelled) setCheckingCode(false);
      });

    return () => {
      cancelled = true;
    };
  }, [oobCode]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();

    if (!isPasswordStrong(newPassword)) {
      toast.error(PASSWORD_POLICY_MESSAGE);
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Las contraseñas no coinciden");
      return;
    }

    setLoading(true);

    if (isFirebaseReset && oobCode) {
      try {
        const auth = getFirebaseAuth();
        await confirmPasswordReset(auth, oobCode, newPassword);
        if (!emailHint) {
          toast.error("No se pudo identificar el correo. Usa el enlace de Orion.");
          setLoading(false);
          return;
        }
        const cred = await signInWithEmailAndPassword(auth, emailHint, newPassword);
        const idToken = await cred.user.getIdToken();
        const res = await api.auth.resetPasswordFromFirebase(idToken, newPassword);
        if (!res.success) {
          toast.error(res.error || "No se pudo actualizar Orion.");
          setLoading(false);
          return;
        }
        toast.success("Contraseña restablecida con éxito.");
        setTimeout(() => router.push("/"), 2000);
      } catch {
        toast.error("No se pudo usar este enlace. Genera uno nuevo.");
      }
      setLoading(false);
      return;
    }

    if (!token.trim()) {
      toast.error("Ingresa un token válido");
      setLoading(false);
      return;
    }

    const res = await api.auth.resetPassword(token.trim(), newPassword);
    if (res.success) {
      toast.success(res.message || "Contraseña restablecida con éxito.");
      setTimeout(() => router.push("/"), 2000);
    } else {
      toast.error(res.error || "Error al restablecer contraseña");
    }
    setLoading(false);
  }

  const canSubmit = !loading && isPasswordValid && passwordsMatch;

  return (
    <AuthSpatialShell
      mode="recovery"
      heading="Nueva contraseña"
      maxWidthClass="max-w-[360px]"
    >
      <StaggerGroup className="space-y-4">
        {oobError && (
          <StaggerItem className="space-y-2 rounded-xl border border-rose-500/30 bg-rose-500/[0.08] p-3 text-xs text-rose-200">
            <p className="font-light">{oobError}</p>
            <Link
              href="/forgot-password"
              className="inline-flex rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-black hover:bg-neutral-200"
            >
              Generar enlace
            </Link>
          </StaggerItem>
        )}

        {checkingCode && (
          <StaggerItem>
            <p className="text-center text-xs text-white/45">Verificando enlace...</p>
          </StaggerItem>
        )}

        {!oobError && !checkingCode && (
          <form onSubmit={handleSubmit} className="space-y-4">
            {!isFirebaseReset && !token && (
              <StaggerItem>
                <label className="mb-1.5 block text-[11px] font-light text-white/50">
                  Token
                </label>
                <input
                  type="text"
                  required
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="Pegar token..."
                  className={`${INPUT_CLASS} font-mono text-xs`}
                />
              </StaggerItem>
            )}

            {emailHint && (
              <StaggerItem>
                <p className="text-xs font-light text-white/45">
                  Cuenta: <span className="text-white">{emailHint}</span>
                </p>
              </StaggerItem>
            )}

            <StaggerItem>
              <label className="mb-1.5 block text-[11px] font-light text-white/50">
                Nueva contraseña
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  className={`${INPUT_CLASS} pr-10`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Ocultar contraseña" : "Ver contraseña"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-white/40 transition-colors hover:text-white"
                >
                  {showPassword ? (
                    <ModuleGlyph id="eye-off" className="h-4 w-4" />
                  ) : (
                    <ModuleGlyph id="eye" className="h-4 w-4" />
                  )}
                </button>
              </div>
            </StaggerItem>

            <StaggerItem>
              <label className="mb-1.5 block text-[11px] font-light text-white/50">
                Confirmar contraseña
              </label>
              <input
                type={showPassword ? "text" : "password"}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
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
              <PasswordStrengthHints password={newPassword} />
            </StaggerItem>

            <StaggerItem>
              <motion.button
                type="submit"
                disabled={!canSubmit}
                whileHover={reduced || !canSubmit ? undefined : { scale: 1.015, y: -1 }}
                whileTap={reduced || !canSubmit ? undefined : { scale: 0.985 }}
                transition={SPATIAL_SPRING}
                className="flex w-full items-center justify-center rounded-xl bg-gradient-to-r from-teal-300 via-teal-400 to-emerald-400 py-3 text-xs font-semibold text-black shadow-[0_10px_30px_rgba(20,184,166,0.3)] disabled:opacity-45 disabled:shadow-none"
              >
                {loading ? "Actualizando..." : "Guardar contraseña"}
              </motion.button>
            </StaggerItem>
          </form>
        )}

        <StaggerItem className="text-center">
          <Link
            href="/"
            className="text-xs font-light text-white/45 transition-colors hover:text-white"
          >
            Volver al inicio
          </Link>
        </StaggerItem>
      </StaggerGroup>
    </AuthSpatialShell>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-black text-xs text-white/45">
          Cargando...
        </div>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}
