"use client";

import { useState } from "react";
import { Factory01Icon, Invoice01Icon, PlusSignIcon } from "@hugeicons/core-free-icons";
import { SegmentedToggle } from "@/components/layout/segmented-toggle";
import type { AppIcon } from "@/lib/icons";
import type { AddedCenters, CreatedFactory } from "@/lib/schemas/onboarding";
import { cn } from "@/lib/utils";
import { StandaloneCard } from "@/app/(standalone)/_components/standalone-card";
import { QuoteStep } from "../quote/quote-step";
import { AddCentersStep } from "./add-centers-step";
import { CreateFactoryStep } from "./create-factory-step";
import { CreatedStep } from "./created-step";
import { PasswordStep } from "./password-step";

type Mode = "factory" | "centers" | "quote";

const MODE_OPTIONS: Array<{
  value: Mode;
  label: string;
  icon: AppIcon;
  description: string;
}> = [
  {
    value: "factory",
    label: "New factory",
    icon: Factory01Icon,
    description: "Creates the factory, its admin user and its centers.",
  },
  {
    value: "centers",
    label: "Add centers",
    icon: PlusSignIcon,
    description: "Adds centers to an existing factory, numbered after its current ones.",
  },
  {
    value: "quote",
    label: "Quote",
    icon: Invoice01Icon,
    description: "Makes a quotation PDF. Quotes aren't saved, so keep the downloaded file.",
  },
];

export function AdminPanel({ className }: { className?: string }) {
  // The password lives only in this component, so reloading the page asks for it again.
  const [password, setPassword] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("factory");
  const [created, setCreated] = useState<CreatedFactory | null>(null);
  const [added, setAdded] = useState<AddedCenters | null>(null);

  if (password === null) {
    return (
      <StandaloneCard
        className={className}
        title="Admin"
        description="Enter the admin password to continue."
      >
        <PasswordStep onUnlock={setPassword} />
      </StandaloneCard>
    );
  }

  if (created) {
    return (
      <StandaloneCard
        className={className}
        title={created.factory.name}
        description={`Factory created. Its admin signs in as ${created.admin.username}.`}
      >
        <CreatedStep
          result={created}
          resetLabel="Create another factory"
          onReset={() => setCreated(null)}
        />
      </StandaloneCard>
    );
  }

  if (added) {
    return (
      <StandaloneCard
        className={className}
        title={added.factory.name}
        description="Centers added. The factory's admin and existing centers are unchanged."
      >
        <CreatedStep result={added} resetLabel="Add more centers" onReset={() => setAdded(null)} />
      </StandaloneCard>
    );
  }

  const current = MODE_OPTIONS.find((option) => option.value === mode) ?? MODE_OPTIONS[0];
  return (
    <StandaloneCard
      className={cn(className, mode === "quote" && "max-w-2xl")}
      title={current.label}
      description={current.description}
    >
      <div className="flex flex-col gap-4">
        <SegmentedToggle
          value={mode}
          onValueChange={setMode}
          options={MODE_OPTIONS}
          ariaLabel="Admin task"
          className="w-full"
          itemClassName="flex-1 text-xs"
          renderLabel={(option) => <span>{option.label}</span>}
        />
        {mode === "factory" && <CreateFactoryStep password={password} onCreated={setCreated} />}
        {mode === "centers" && <AddCentersStep password={password} onAdded={setAdded} />}
        {mode === "quote" && <QuoteStep />}
      </div>
    </StandaloneCard>
  );
}
