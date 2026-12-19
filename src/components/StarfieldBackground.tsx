"use client";

import { useEffect, useRef } from "react";

interface Star {
  x: number;
  y: number;
  r: number;
  baseAlpha: number;
  twinkleSpeed: number;
  twinklePhase: number;
  vx: number;
  vy: number;
  color: string;
}

interface FloatingParticle {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  alpha: number;
  glow: number;
  isGold: boolean;
  pulsePhase: number;
  pulseSpeed: number;
}

export default function StarfieldBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const mouse = { x: -9999, y: -9999, active: false };

    let stars: Star[] = [];
    let particles: FloatingParticle[] = [];

    function initEntities() {
      const area = width * height;
      const starCount = Math.min(240, Math.max(110, Math.floor(area / 7500)));
      const particleCount = Math.min(75, Math.max(35, Math.floor(area / 22000)));

      stars = Array.from({ length: starCount }, () => {
        const tintRoll = Math.random();
        const color =
          tintRoll > 0.85
            ? "45, 212, 191" // suave turquesa
            : tintRoll > 0.65
              ? "191, 219, 254" // blanco azulado estelar
              : "255, 255, 255"; // blanco puro
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          r: Math.random() * 1.15 + 0.3,
          baseAlpha: Math.random() * 0.65 + 0.2,
          twinkleSpeed: Math.random() * 0.02 + 0.005,
          twinklePhase: Math.random() * Math.PI * 2,
          vx: (Math.random() - 0.5) * 0.04,
          vy: (Math.random() - 0.5) * 0.04 - 0.015,
          color,
        };
      });

      particles = Array.from({ length: particleCount }, () => {
        const isGold = Math.random() < 0.42;
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          r: Math.random() * 0.7 + 0.45,
          vx: (Math.random() - 0.5) * 0.28,
          vy: -(Math.random() * 0.25 + 0.08),
          alpha: Math.random() * 0.18 + 0.16,
          glow: Math.random() * 3 + 2,
          isGold,
          pulsePhase: Math.random() * Math.PI * 2,
          pulseSpeed: Math.random() * 0.018 + 0.008,
        };
      });
    }

    function resize() {
      if (!canvas || !ctx) return;
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      initEntities();
    }

    resize();

    const onMouseMove = (e: MouseEvent) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      mouse.active = true;
    };

    const onMouseLeave = () => {
      mouse.active = false;
    };

    window.addEventListener("resize", resize);
    window.addEventListener("mousemove", onMouseMove, { passive: true });
    window.addEventListener("mouseleave", onMouseLeave);

    let rafId = 0;

    function drawFrame(animate: boolean) {
      if (!ctx) return;

      // Fondo negro profundo espacial
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, width, height);

      // Sutil resplandor nebular muy tenue centrado detrás del formulario
      const nebula = ctx.createRadialGradient(
        width * 0.5,
        height * 0.48,
        0,
        width * 0.5,
        height * 0.48,
        Math.max(width, height) * 0.55
      );
      nebula.addColorStop(0, "rgba(20, 184, 166, 0.07)");
      nebula.addColorStop(0.42, "rgba(18, 24, 42, 0.14)");
      nebula.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = nebula;
      ctx.fillRect(0, 0, width, height);

      // Capa 1: Estrellas de fondo con centelleo
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        if (animate) {
          s.twinklePhase += s.twinkleSpeed;
          s.x += s.vx;
          s.y += s.vy;
          if (s.x < 0) s.x = width;
          if (s.x > width) s.x = 0;
          if (s.y < 0) s.y = height;
          if (s.y > height) s.y = 0;
        }
        const alpha = Math.max(
          0.08,
          Math.min(1, s.baseAlpha + Math.sin(s.twinklePhase) * 0.25)
        );
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${s.color}, ${alpha.toFixed(3)})`;
        ctx.fill();
      }

      // Capa 2: Líneas sutiles de constelación entre partículas flotantes cercanas
      const linkDist = 115;
      const linkDistSq = linkDist * linkDist;
      for (let i = 0; i < particles.length; i++) {
        const p1 = particles[i];
        for (let j = i + 1; j < particles.length; j++) {
          const p2 = particles[j];
          const dx = p1.x - p2.x;
          const dy = p1.y - p2.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < linkDistSq) {
            const ratio = 1 - Math.sqrt(distSq) / linkDist;
            const lineAlpha = ratio * 0.14;
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.strokeStyle =
              p1.isGold || p2.isGold
                ? `rgba(45, 212, 191, ${lineAlpha.toFixed(3)})`
                : `rgba(226, 232, 240, ${(lineAlpha * 0.85).toFixed(3)})`;
            ctx.lineWidth = 0.65;
            ctx.stroke();
          }
        }
      }

      // Capa 3: Partículas luminosas flotantes (interactúan suavemente con el cursor)
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (animate) {
          p.pulsePhase += p.pulseSpeed;
          p.x += p.vx;
          p.y += p.vy;

          if (mouse.active) {
            const dx = p.x - mouse.x;
            const dy = p.y - mouse.y;
            const distSq = dx * dx + dy * dy;
            const radius = 140;
            if (distSq < radius * radius && distSq > 1) {
              const dist = Math.sqrt(distSq);
              const force = ((radius - dist) / radius) * 0.08;
              p.x += (dx / dist) * force * 6;
              p.y += (dy / dist) * force * 6;
            }
          }

          if (p.x < -20) p.x = width + 20;
          if (p.x > width + 20) p.x = -20;
          if (p.y < -20) p.y = height + 20;
          if (p.y > height + 20) p.y = -20;
        }

        const currentAlpha = Math.max(
          0.1,
          Math.min(0.38, p.alpha + Math.sin(p.pulsePhase) * 0.06)
        );
        const rgb = p.isGold ? "20, 184, 166" : "210, 218, 230";

        // Halo muy tenue, sin resplandor fuerte
        const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.glow);
        grad.addColorStop(0, `rgba(${rgb}, ${(currentAlpha * 0.22).toFixed(3)})`);
        grad.addColorStop(0.45, `rgba(${rgb}, ${(currentAlpha * 0.06).toFixed(3)})`);
        grad.addColorStop(1, `rgba(${rgb}, 0)`);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.glow, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();

        // Núcleo brillante de la partícula
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${rgb}, ${currentAlpha.toFixed(3)})`;
        ctx.fill();
      }
    }

    if (prefersReducedMotion) {
      drawFrame(false);
    } else {
      const loop = () => {
        drawFrame(true);
        rafId = window.requestAnimationFrame(loop);
      };
      rafId = window.requestAnimationFrame(loop);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseleave", onMouseLeave);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 h-full w-full pointer-events-none select-none"
    />
  );
}
