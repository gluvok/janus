import { cn } from "cn";
import { useState } from "react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { CreatedFactory } from "@/schemas/onboarding";

import { CreateFactoryStep } from "./create-factory-step";
import { CreatedStep } from "./created-step";
import { PasswordStep } from "./password-step";

export function AdminPanel({ className, ...props }: React.ComponentProps<"div">) {
  // The password and the one-time secrets live only in this component's state: never in a
  // store, the URL or storage. Reloading the page asks for the password again.
  const [password, setPassword] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatedFactory | null>(null);

  let title = "Admin";
  let description = "Enter the admin password to continue.";
  if (created) {
    title = created.factory.name;
    description = `Factory created. Its admin signs in as ${created.admin.username}.`;
  } else if (password) {
    title = "New factory";
    description = "Creates the factory, its admin user and its centers.";
  }

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <Card className="rounded-xl border border-border/75 bg-card/95 shadow-xs">
        <CardHeader className="flex flex-col gap-1.5">
          <CardTitle className="text-lg font-bold tracking-tight">{title}</CardTitle>
          <CardDescription className="text-xs text-muted-foreground">{description}</CardDescription>
        </CardHeader>
        <CardContent>
          {password === null ? (
            <PasswordStep onUnlock={setPassword} />
          ) : created ? (
            <CreatedStep created={created} onDone={() => setCreated(null)} />
          ) : (
            <CreateFactoryStep password={password} onCreated={setCreated} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
