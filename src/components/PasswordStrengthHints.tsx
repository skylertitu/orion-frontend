"use client";

import { getPasswordRules, passwordStrength } from "@/lib/passwordPolicy";
import { ModuleGlyph } from "@/components/ModuleGlyph";

export default function PasswordStrengthHints({ password }: { password: string }) {
  const rules = getPasswordRules(password);
  const strength = passwordStrength(password);

  return (
    <div className="space-y-2">
      {password.length > 0 && (
        <div className="space-y-1">
          <div className="flex justify-between text-[10px] font-medium text-zinc-400">
            <span>Fuerza de la contraseña:</span>
            <span className="font-bold text-white">{strength.label}</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
            <div
              className={`h-full rounded-full ${strength.color} transition-all duration-300`}
              style={{ width: `${(strength.passed / 4) * 100}%` }}
            />
          </div>
        </div>
      )}
      <div className="rounded-xl border border-zinc-800 bg-[#111726]/60 p-2.5 space-y-1 text-[11px]">
        <div className={`flex items-center gap-2 ${rules.minLength ? "text-gold font-bold" : "text-zinc-500"}`}>
          {rules.minLength ? <ModuleGlyph id="check" className="h-3 w-3 text-gold shrink-0" /> : <span className="h-3 w-3 flex items-center justify-center">•</span>}
          <span>Mínimo 8 caracteres</span>
        </div>
        <div className={`flex items-center gap-2 ${rules.hasUpperLower ? "text-gold font-bold" : "text-zinc-500"}`}>
          {rules.hasUpperLower ? <ModuleGlyph id="check" className="h-3 w-3 text-gold shrink-0" /> : <span className="h-3 w-3 flex items-center justify-center">•</span>}
          <span>Mayúsculas y minúsculas (a-Z)</span>
        </div>
        <div className={`flex items-center gap-2 ${rules.hasNumber ? "text-gold font-bold" : "text-zinc-500"}`}>
          {rules.hasNumber ? <ModuleGlyph id="check" className="h-3 w-3 text-gold shrink-0" /> : <span className="h-3 w-3 flex items-center justify-center">•</span>}
          <span>Al menos un número (0-9)</span>
        </div>
        <div className={`flex items-center gap-2 ${rules.hasSymbol ? "text-gold font-bold" : "text-zinc-500"}`}>
          {rules.hasSymbol ? <ModuleGlyph id="check" className="h-3 w-3 text-gold shrink-0" /> : <span className="h-3 w-3 flex items-center justify-center">•</span>}
          <span>Al menos un símbolo (!@#$%^&*)</span>
        </div>
      </div>
    </div>
  );
}
