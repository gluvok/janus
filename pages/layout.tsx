import "@/styles.css";

import { BootingScreen } from "@/components/app-shell/booting-screen";
import { DashboardShell } from "@/components/app-shell/dashboard-shell";
import { QueryProvider } from "@/components/app-shell/query-provider";
import { Toaster } from "@/components/ui/toast";

// Every page but the named-layout ones (login, onboarding: `layout = "!standalone"`).
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <Toaster>
      <QueryProvider>
        <BootingScreen>
          <DashboardShell>{children}</DashboardShell>
        </BootingScreen>
      </QueryProvider>
    </Toaster>
  );
}
