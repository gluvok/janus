"use client";

import { useState } from "react";
import { BrandHeading } from "@/app/(standalone)/_components/brand-heading";
import { CenteredPage } from "@/app/(standalone)/_components/centered-page";
import { StandaloneCard } from "@/app/(standalone)/_components/standalone-card";
import { AdminShell } from "./admin-shell";
import { PasswordStep } from "./password-step";

export function AdminPanel() {
  // The password lives only in this component, so reloading the page asks for it again.
  const [password, setPassword] = useState<string | null>(null);

  if (password !== null) {
    return <AdminShell password={password} onLock={() => setPassword(null)} />;
  }

  return (
    <CenteredPage>
      <BrandHeading subtitle="Admin panel" />
      <StandaloneCard title="Unlock" description="Enter the admin password to continue.">
        <PasswordStep onUnlock={setPassword} />
      </StandaloneCard>
    </CenteredPage>
  );
}
