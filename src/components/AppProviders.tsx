"use client";

import ToastHost from "@/components/ToastHost";
import CommandPalette from "@/components/CommandPalette";

export default function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <ToastHost />
      <CommandPalette />
    </>
  );
}
