"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { api } from "@/lib/api";
import { toast } from "@/lib/toast";
import StarfieldBackground from "@/components/StarfieldBackground";

export default function ForgotPasswordPage() {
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
      toast.success("Pide un enlace nuevo aquí y ábrelo en Orion. No uses la página blanca de Firebase.");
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
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-black px-5 py-10 text-white font-sans">
      <StarfieldBackground />
      <div className="relative z-10 flex w-full max-w-[360px] flex-col items-center gap-7">
        <Link href="/" className="flex flex-col items-center gap-3 text-center">
          <div
            aria-label="Espacio para logo de Orion"
            className="h-20 w-20 rounded-full border border-white/15 bg-white/[0.03] backdrop-blur-sm shadow-[0_0_40px_rgba(240,196,60,0.12)] overflow-hidden"
          >
            {/* Coloca aquí la imagen circular del logo */}
          </div>
          <span className="text-xl font-black tracking-[0.28em] text-gold">ORION</span>
        </Link>

        <div className="w-full space-y-5">
          <div>
            <h1 className="text-xl font-bold text-white tracking-tight">Recuperar Contraseña</h1>
            <p className="text-xs text-zinc-400 mt-1">
              El correo de Gmail abre Firebase, no Orion. Gmail suele invalidar ese enlace al
              escanearlo. Usa el botón de esta pantalla.
            </p>
          </div>

          {(resetUrl || googleAccount) && (
            <div className="rounded-xl border border-white/12 bg-white/[0.04] backdrop-blur-md p-3.5 text-xs text-zinc-300 space-y-2">
              {googleAccount && (
                <p>
                  Esta cuenta también puede entrar con <strong>Continuar con Google</strong>.
                </p>
              )}
              {resetUrl && (
                <Link
                  href={resetUrl}
                  className="inline-block rounded-lg bg-gold px-3 py-1.5 text-xs font-bold text-black hover:bg-gold-light"
                >
                  Restablecer contraseña en Orion →
                </Link>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs text-zinc-400 font-medium">Correo electrónico</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu@email.com"
                className="w-full rounded-xl border border-white/12 bg-white/[0.04] px-4 py-3 text-xs text-white placeholder-zinc-500 backdrop-blur-md outline-none focus:border-gold focus:bg-white/[0.07] transition-all"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-gold hover:bg-gold-light py-3 text-xs font-bold text-black transition-all shadow-lg shadow-gold/20 disabled:opacity-50"
            >
              {loading ? "Generando enlace..." : "Generar enlace de Orion"}
            </button>
          </form>

          <div className="text-center pt-2">
            <Link href="/" className="text-xs text-zinc-400 hover:text-white transition-colors">
              ← Volver al Inicio de Sesión
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
