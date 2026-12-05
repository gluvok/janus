import { DashboardShell } from "@/components/app-shell/dashboard-shell";

// No loading boundary here: the root layout reads the session and the saved sidebar state, so
// arriving from the login page doesn't show the boot splash a second time.
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <DashboardShell>{children}</DashboardShell>;
}
