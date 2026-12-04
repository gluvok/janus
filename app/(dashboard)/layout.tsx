import { Suspense } from "react";
import { cookies } from "next/headers";
import { getServerSession } from "@/lib/auth";
import { DashboardShell } from "@/components/app-shell/dashboard-shell";
import { SessionProvider } from "@/components/app-shell/session-provider";
import { LoadingState } from "@/components/data-table/loading-state";

/**
 * Reads the request: the saved sidebar state, and the session (passed down unresolved, so only
 * the components that show the user wait for the database).
 */
async function RequestShell({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  return (
    <SessionProvider sessionPromise={getServerSession()}>
      <DashboardShell defaultOpen={cookieStore.get("sidebar_state")?.value !== "false"}>
        {children}
      </DashboardShell>
    </SessionProvider>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    // The prerendered shell: sidebar and header with the default sidebar state, so the frame is
    // on screen before the request is read.
    <Suspense
      fallback={
        <DashboardShell defaultOpen>
          <LoadingState />
        </DashboardShell>
      }
    >
      <RequestShell>{children}</RequestShell>
    </Suspense>
  );
}
