"use client";

import { usePathname } from "next/navigation";
import AuthGuard from "@/components/AuthGuard";
import DeskTopbar from "@/components/DeskTopbar";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthGuard>
      <DashboardShell>{children}</DashboardShell>
    </AuthGuard>
  );
}

function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const terminal = pathname === "/mercado" || pathname === "/estrategias" || pathname === "/lucy";

  return (
    <div className="relative flex h-dvh min-h-0 flex-col overflow-hidden bg-[#07070a] font-sans text-white">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[22rem] bg-[radial-gradient(ellipse_at_top,_rgba(20,184,166,0.08),transparent_62%)]" />
      <DeskTopbar />
      <div className={`relative min-h-0 min-w-0 flex-1 ${terminal ? "overflow-hidden" : "overflow-y-auto"}`}>
        {terminal ? (
          children
        ) : (
          <div className="mx-auto w-full max-w-[1400px] px-5 pt-6 pb-16 sm:px-8">{children}</div>
        )}
      </div>
    </div>
  );
}
