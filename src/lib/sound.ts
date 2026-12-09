"use client";

import { loadUiPrefs } from "./uiPrefs";

type SoundType = "buy" | "sell" | "close" | "error" | "click";

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === "suspended") {
    void audioCtx.resume();
  }
  return audioCtx;
}

/**
 * Sintetizador sutil de audio para eventos de trading usando Web Audio API.
 * No requiere archivos externos, tiene 0ms de latencia y volumen profesional.
 */
export function playTradeSound(type: SoundType, force = false): void {
  const prefs = loadUiPrefs();
  if (!prefs.toastSound && !force) return;

  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === "buy") {
      // Tono ascendente suave (C5 -> E5, 523Hz -> 659Hz)
      osc.type = "sine";
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.12);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.04, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

      osc.start(now);
      osc.stop(now + 0.14);
    } else if (type === "sell") {
      // Tono descendente suave (E5 -> C5, 659Hz -> 523Hz)
      osc.type = "sine";
      osc.frequency.setValueAtTime(659.25, now);
      osc.frequency.exponentialRampToValueAtTime(523.25, now + 0.12);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.04, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

      osc.start(now);
      osc.stop(now + 0.14);
    } else if (type === "close") {
      // Chime limpio y nítido (D5, 587Hz)
      osc.type = "sine";
      osc.frequency.setValueAtTime(587.33, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.035, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);

      osc.start(now);
      osc.stop(now + 0.12);
    } else if (type === "error") {
      // Tono grave de advertencia (220Hz -> 180Hz)
      osc.type = "triangle";
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(175, now + 0.15);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.05, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

      osc.start(now);
      osc.stop(now + 0.16);
    } else if (type === "click") {
      // Click ultracorto
      osc.type = "sine";
      osc.frequency.setValueAtTime(800, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.02, now + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.03);

      osc.start(now);
      osc.stop(now + 0.03);
    }
  } catch {
    // Si el navegador bloquea audio sin interacción previa, ignorar silenciosamente
  }
}
