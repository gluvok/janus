import type * as React from "react";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";

export function StandaloneCard({
  title,
  description,
  children,
}: {
  title: React.ReactNode;
  description: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Card className="rounded-xl border border-border/75 bg-card/95 shadow-xs">
      <CardHeader className="flex flex-col gap-1.5">
        <h1
          data-slot="card-title"
          className="font-heading text-lg font-bold tracking-tight text-balance"
        >
          {title}
        </h1>
        <CardDescription className="text-xs text-muted-foreground">{description}</CardDescription>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}
