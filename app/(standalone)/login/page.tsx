import { Suspense } from "react";
import type { Metadata } from "next";
import { LoginForm } from "@/app/(standalone)/login/_components/login-form";
import { BrandLogo } from "@/components/app-shell/brand-logo";
import { Spinner } from "@/components/ui/spinner";

// BootingScreen renders pages only in the browser, once saved table state has loaded, so the
// server has nothing to validate for instant navigation here.
export const instant = false;

export const metadata: Metadata = {
  title: "Login",
  description: "Login to Mesto Automations Platform",
};

export default function LoginPage() {
  return (
    <div className="flex w-full max-w-sm flex-col gap-6">
      <div className="flex flex-col items-center gap-2 self-center text-center">
        <BrandLogo size={48} priority className="size-12 rounded-lg drop-shadow-xs" />
        <div className="flex flex-col">
          <span className="font-heading font-bold text-base tracking-tight text-foreground">
            Mesto
          </span>
          <span className="text-2xs text-muted-foreground">Automations Platform</span>
        </div>
      </div>

      <Suspense
        fallback={
          <div className="flex justify-center p-8">
            <Spinner className="size-6 text-primary" />
          </div>
        }
      >
        <LoginForm />
      </Suspense>
    </div>
  );
}
