import { Suspense } from "react";
import { cookies } from "next/headers";
import { BootSplash } from "@/components/app-shell/boot-splash";
import { DashboardShell } from "@/components/app-shell/dashboard-shell";

/** Reads the saved sidebar state, so it streams in behind the static document shell. */
async function SidebarStateShell({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  return (
    <DashboardShell defaultOpen={cookieStore.get("sidebar_state")?.value !== "false"}>
      {children}
    </DashboardShell>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<BootSplash />}>
      <SidebarStateShell>{children}</SidebarStateShell>
    </Suspense>
  );
}
