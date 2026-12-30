"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { api } from "@/lib/api";
import { toast } from "@/lib/toast";
import AuthSpatialShell from "@/components/AuthSpatialShell";
import { StaggerGroup, StaggerItem, SPATIAL_SPRING } from "@/components/MotionPrimitives";

const INPUT_CLASS =
  "w-full rounded-xl border border-white/[0.1] bg-white/[0.03] px-3.5 py-2.5 text-[13px] font-light text-white placeholder-white/25 backdrop-blur-md outline-none transition-all duration-200 hover:border-white/20 focus:border-teal-400/65 focus:bg-white/[0.06] focus:shadow-[0_0_0_3px_rgba(20,184,166,0.12)]";

export default function ForgotPasswordPage() {
  const reduced = useReducedMotion();
  const [email, setEmail] = useState("");
  const [resetUrl, setResetUrl] = useState<string | null>(null);
  const [googleAccount, setGoogleAccount] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setResetUrl(null);
    setGoogleAccount(false);
    setLoading(true);

    const res = await api.auth.forgotPassword(email.trim());

    if (res.success) {
      toast.success("Enlace generado. Ábrelo directamente desde aquí.");
      setGoogleAccount(Boolean(res.data?.googleAccount));
      if (res.data?.resetUrl) {
        setResetUrl(res.data.resetUrl);
      } else if (res.data?.resetToken) {
        setResetUrl(`/reset-password?token=${res.data.resetToken}`);
      }
    } else {
      toast.error(res.error || "Error al solicitar recuperación");
    }

    setLoading(false);
  }

  return (
    <AuthSpatialShell
      mode="recovery"
      heading="Recuperar contraseña"
      maxWidthClass="max-w-[340px]"
    >
      <StaggerGroup className="space-y-4">
        {(resetUrl || googleAccount) && (
          <StaggerItem className="space-y-2.5 rounded-xl border border-teal-400/25 bg-teal-500/[0.06] p-3 text-xs text-white/80">
            {googleAccount && (
              <p className="font-light">
                Esta cuenta también puede entrar con <strong className="font-medium text-white">Google</strong>.
              </p>
            )}
            {resetUrl && (
              <Link
                href={resetUrl}
                className="inline-flex rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-black hover:bg-neutral-200"
              >
                Restablecer contraseña
              </Link>
            )}
          </StaggerItem>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <StaggerItem>
            <label className="mb-1.5 block text-[11px] font-light text-white/50">
              Correo
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="tu@email.com"
              autoComplete="email"
              className={INPUT_CLASS}
            />
          </StaggerItem>

          <StaggerItem>
            <motion.button
              type="submit"
              disabled={loading}
              whileHover={reduced || loading ? undefined : { scale: 1.015, y: -1 }}
              whileTap={reduced || loading ? undefined : { scale: 0.985 }}
              transition={SPATIAL_SPRING}
              className="flex w-full items-center justify-center rounded-xl bg-gradient-to-r from-teal-300 via-teal-400 to-emerald-400 py-3 text-xs font-semibold text-black shadow-[0_10px_30px_rgba(20,184,166,0.3)] disabled:opacity-50"
            >
              {loading ? "Generando..." : "Generar enlace"}
            </motion.button>
          </StaggerItem>
        </form>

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
