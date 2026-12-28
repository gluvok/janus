"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { BrandHeading } from "@/app/(standalone)/_components/brand-heading";
import { CenteredPage } from "@/app/(standalone)/_components/centered-page";
import { StandaloneCard } from "@/app/(standalone)/_components/standalone-card";
import { Spinner } from "@/components/ui/spinner";
import { PasswordStep } from "./password-step";

export const preloadAdminShell = () => import("./admin-shell");

const AdminShell = dynamic(() => preloadAdminShell().then((m) => m.AdminShell), {
  ssr: false,
  loading: () => (
    <CenteredPage>
      <output className="flex justify-center p-8" aria-busy="true">
        <Spinner
          className="size-6 text-primary"
          aria-hidden="true"
          role={undefined}
          aria-label={undefined}
        />
        <span className="sr-only">Loading Admin Panel…</span>
      </output>
    </CenteredPage>
  ),
});

export function AdminPanel() {
  // The password lives only in this component, so reloading the page asks for it again.
  const [password, setPassword] = useState<string | null>(null);

  if (password !== null) {
    return <AdminShell password={password} onLock={() => setPassword(null)} />;
  }

  return (
    <CenteredPage>
      <BrandHeading subtitle="Admin Panel" />
      <StandaloneCard
        title="Unlock Admin Panel"
        description="Enter the admin password to continue."
      >
        <PasswordStep onUnlock={setPassword} />
      </StandaloneCard>
    </CenteredPage>
  );
}
