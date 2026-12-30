"use client";

import { usePathname } from "next/navigation";
import AuthGuard from "@/components/AuthGuard";
import DeskTopbar from "@/components/DeskTopbar";
import { PageTransition } from "@/components/MotionPrimitives";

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
    <div className="relative flex h-dvh min-h-0 flex-col overflow-hidden bg-black font-sans text-white">
      {/* Iluminación ambiental OLED sutil */}
      <div
        aria-hidden="true"
        className="animate-orion-ambient pointer-events-none absolute inset-x-0 top-0 h-[26rem] bg-[radial-gradient(ellipse_65%_55%_at_50%_-10%,rgba(20,184,166,0.11),transparent_70%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 top-1/3 h-80 w-80 rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.03),transparent_70%)] blur-3xl"
      />

      <DeskTopbar />
      <div className={`relative min-h-0 min-w-0 flex-1 ${terminal ? "overflow-hidden" : "overflow-y-auto"}`}>
        {terminal ? (
          <PageTransition key={pathname} subtle className="h-full min-h-0 w-full">
            {children}
          </PageTransition>
        ) : (
          <PageTransition
            key={pathname}
            className="mx-auto w-full max-w-[1820px] px-5 pt-6 pb-24 sm:px-8 lg:px-10 xl:px-14"
          >
            {children}
          </PageTransition>
        )}
      </div>
    </div>
  );
}
