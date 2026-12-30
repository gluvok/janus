import { Factory01Icon, PlusSignIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "cn";
import { useState } from "react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { AppIcon } from "@/lib/icons";
import type { AddedCenters, CreatedFactory } from "@/schemas/onboarding";

import { AddCentersStep } from "./add-centers-step";
import { CreateFactoryStep } from "./create-factory-step";
import { CreatedStep } from "./created-step";
import { PasswordStep } from "./password-step";

type Mode = "factory" | "centers";

const MODE_OPTIONS: Array<{ value: Mode; label: string; icon: AppIcon }> = [
  { value: "factory", label: "New factory", icon: Factory01Icon },
  { value: "centers", label: "Add centers", icon: PlusSignIcon },
];

export function AdminPanel({ className, ...props }: React.ComponentProps<"div">) {
  // The password and the one-time secrets live only in this component's state: never in a
  // store, the URL or storage. Reloading the page asks for the password again.
  const [password, setPassword] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("factory");
  const [created, setCreated] = useState<CreatedFactory | null>(null);
  const [added, setAdded] = useState<AddedCenters | null>(null);

  let title = "Admin";
  let description = "Enter the admin password to continue.";
  if (created) {
    title = created.factory.name;
    description = `Factory created. Its admin signs in as ${created.admin.username}.`;
  } else if (added) {
    title = added.factory.name;
    description = "Centers added. The factory's admin and existing centers are unchanged.";
  } else if (password && mode === "factory") {
    title = "New factory";
    description = "Creates the factory, its admin user and its centers.";
  } else if (password) {
    title = "Add centers";
    description = "Adds centers to an existing factory, numbered after its current ones.";
  }

  // A toggle group lets the pressed item be clicked off; keep one mode always selected.
  const handleModeChange = (value: unknown[]) => {
    const next = value[0];
    if (next === "factory" || next === "centers") setMode(next);
  };

  let step: React.ReactNode;
  if (password === null) {
    step = <PasswordStep onUnlock={setPassword} />;
  } else if (created) {
    step = (
      <CreatedStep
        result={created}
        resetLabel="Create another factory"
        onReset={() => setCreated(null)}
      />
    );
  } else if (added) {
    step = (
      <CreatedStep result={added} resetLabel="Add more centers" onReset={() => setAdded(null)} />
    );
  } else {
    step = (
      <div className="flex flex-col gap-4">
        <ToggleGroup
          variant="outline"
          size="sm"
          spacing={0}
          value={[mode]}
          onValueChange={handleModeChange}
          aria-label="Onboarding workflow"
          className="w-full"
        >
          {MODE_OPTIONS.map((option) => (
            <ToggleGroupItem
              key={option.value}
              value={option.value}
              className="flex-1 text-xs data-pressed:border-primary data-pressed:bg-primary data-pressed:text-primary-foreground data-pressed:hover:bg-primary data-pressed:hover:text-primary-foreground"
            >
              <HugeiconsIcon icon={option.icon} data-icon="inline-start" />
              <span>{option.label}</span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {mode === "factory" ? (
          <CreateFactoryStep password={password} onCreated={setCreated} />
        ) : (
          <AddCentersStep password={password} onAdded={setAdded} />
        )}
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <Card className="rounded-xl border border-border/75 bg-card/95 shadow-xs">
        <CardHeader className="flex flex-col gap-1.5">
          <CardTitle className="text-lg font-bold tracking-tight">{title}</CardTitle>
          <CardDescription className="text-xs text-muted-foreground">{description}</CardDescription>
        </CardHeader>
        <CardContent>{step}</CardContent>
      </Card>
    </div>
  );
}
