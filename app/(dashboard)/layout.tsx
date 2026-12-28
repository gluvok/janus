import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/app-shell/dashboard-shell";
import { getServerSession } from "@/lib/auth";

// No loading boundary here: the root layout reads the session and the saved sidebar state, so
// arriving from the login page doesn't show the boot splash a second time. React cache() shares
// this single DB session check with SessionShell in app/layout.tsx.
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession();
  if (!session) {
    redirect("/login");
  }
  return <DashboardShell>{children}</DashboardShell>;
}
