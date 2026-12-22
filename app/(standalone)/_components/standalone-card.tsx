import type * as React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function StandaloneCard({
  title,
  description,
  className,
  children,
}: {
  title: React.ReactNode;
  description: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Card className={cn("rounded-xl border border-border/75 bg-card/95 shadow-xs", className)}>
      <CardHeader className="flex flex-col gap-1.5">
        <CardTitle className="text-lg font-bold tracking-tight">{title}</CardTitle>
        <CardDescription className="text-xs text-muted-foreground">{description}</CardDescription>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}
