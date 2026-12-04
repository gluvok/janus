import type { Metadata } from "next";
import { AdminPanel } from "@/app/(standalone)/quiet-harbor-gate/_components/admin-panel/admin-panel";

export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return (
    <div className="flex min-h-svh w-full flex-col items-center justify-center p-6 md:p-10 bg-background">
      <AdminPanel className="w-full max-w-md" />
    </div>
  );
}
