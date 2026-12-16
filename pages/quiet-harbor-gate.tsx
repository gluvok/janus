import { AdminPanel } from "@/components/onboarding/admin-panel";

export const layout = "!standalone";

export default function AdminPage() {
  return (
    <div className="flex min-h-svh w-full flex-col items-center justify-center bg-background p-6 md:p-10">
      <AdminPanel className="w-full max-w-md" />
    </div>
  );
}
