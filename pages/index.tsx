import { useEffect } from "react";

import { Dashboard } from "@/components/dashboard";
import { LoginForm } from "@/components/login-form";
import { useSession } from "@/stores/session";

export default function Home() {
  const status = useSession((s) => s.status);

  useEffect(() => {
    void useSession.getState().check();
  }, []);

  if (status === "booting") {
    return (
      <div className="flex min-h-svh items-center justify-center text-sm text-muted-foreground">
        Booting up
      </div>
    );
  }

  if (status === "signedOut") {
    return (
      <div className="flex min-h-svh w-full items-center justify-center p-6 md:p-10">
        <div className="w-full max-w-sm">
          <LoginForm />
        </div>
      </div>
    );
  }

  return <Dashboard />;
}
