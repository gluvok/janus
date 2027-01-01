import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BrandHeading } from "@/app/(standalone)/_components/brand-heading";
import { CenteredPage } from "@/app/(standalone)/_components/centered-page";
import { LoginForm } from "@/app/(standalone)/login/_components/login-form";
import { Spinner } from "@/components/ui/spinner";
import { getServerSession } from "@/lib/auth";
import { sanitizeRedirectPath } from "@/lib/redirect";

// BootingScreen renders pages only in the browser, once saved table state has loaded, so the
// server has nothing to validate for instant navigation here.
export const instant = false;

export const metadata: Metadata = {
  title: "Log In",
  description: "Log in to Mesto Automations Platform",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (await getServerSession()) {
    const { next } = await searchParams;
    redirect(sanitizeRedirectPath(typeof next === "string" ? next : null));
  }
  return (
    <CenteredPage>
      <BrandHeading subtitle="Automations Platform" />
      <Suspense
        fallback={
          <div className="flex justify-center p-8">
            <Spinner className="size-6 text-primary" aria-label="Loading…" />
          </div>
        }
      >
        <LoginForm />
      </Suspense>
    </CenteredPage>
  );
}
