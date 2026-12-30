"use client";

import { motion } from "framer-motion";
import { getPasswordRules, passwordStrength } from "@/lib/passwordPolicy";
import { ModuleGlyph } from "@/components/ModuleGlyph";
import { SPATIAL_EASE } from "@/components/MotionPrimitives";

export default function PasswordStrengthHints({ password }: { password: string }) {
  const rules = getPasswordRules(password);
  const strength = passwordStrength(password);

  const items = [
    { ok: rules.minLength, label: "8+ caracteres" },
    { ok: rules.hasUpperLower, label: "Mayús. y minús." },
    { ok: rules.hasNumber, label: "Número" },
    { ok: rules.hasSymbol, label: "Símbolo" },
  ];

  return (
    <div className="space-y-2 pt-0.5">
      {password.length > 0 && (
        <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.08]">
          <motion.div
            initial={false}
            animate={{ width: `${(strength.passed / 4) * 100}%` }}
            transition={{ duration: 0.3, ease: SPATIAL_EASE }}
            className={`h-full rounded-full ${strength.color}`}
          />
        </div>
      )}

      <div className="flex flex-wrap gap-x-3.5 gap-y-1 text-[11px]">
        {items.map((item) => (
          <span
            key={item.label}
            className={`inline-flex items-center gap-1.5 transition-colors duration-200 ${
              item.ok ? "text-teal-300" : "font-light text-white/35"
            }`}
          >
            {item.ok ? (
              <ModuleGlyph id="check" className="h-3 w-3 text-teal-300" />
            ) : (
              <span className="h-1 w-1 rounded-full bg-white/30" />
            )}
            <span>{item.label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
