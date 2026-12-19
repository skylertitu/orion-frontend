"use client";

import ToastHost from "@/components/ToastHost";
import ConfirmHost from "@/components/ConfirmHost";
import CommandPalette from "@/components/CommandPalette";

export default function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <ToastHost />
      <ConfirmHost />
      <CommandPalette />
    </>
  );
}
