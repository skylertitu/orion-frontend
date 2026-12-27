"use client";

export default function OrionMark({ className = "h-24 w-24" }: { className?: string }) {
  return (
    <img
      src="/orion-logo.png"
      alt="Orion"
      draggable={false}
      className={`select-none object-contain mix-blend-screen ${className}`}
    />
  );
}
