import type { Metadata } from "next";
import { AdminPanel } from "@/app/(standalone)/quiet-harbor-gate/_components/admin-panel/admin-panel";

// BootingScreen renders pages only in the browser, once saved table state has loaded, so the
// server has nothing to validate for instant navigation here.
export const instant = false;

export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return <AdminPanel className="w-full max-w-md" />;
}
