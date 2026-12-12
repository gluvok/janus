import { useEffect } from "react";

import { Dashboard } from "@/components/dashboard";
import { LoginForm } from "@/components/login-form";
import { useSession } from "@/stores/session";

export default function Home() {
  const user = useSession((s) => s.user);

  useEffect(() => {
    void useSession.getState().check();
  }, []);

  if (user) return <Dashboard />;

  return (
    <div className="flex min-h-svh w-full items-center justify-center p-6 md:p-10">
      <div className="w-full max-w-sm">
        <LoginForm />
      </div>
    </div>
  );
}
