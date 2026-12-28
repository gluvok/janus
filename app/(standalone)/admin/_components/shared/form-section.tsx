import type * as React from "react";
import { FieldLegend, FieldSet } from "@/components/ui/field";
import { cn } from "@/lib/utils";

/** A compact titled group of fields in a document form. */
export function FormSection({
  title,
  className,
  children,
}: {
  title: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <FieldSet className="gap-0 border-t border-border/80 pt-3.5 first:border-t-0 first:pt-0">
      {/* Unfloated, a legend sits on the top border rather than below it. */}
      <FieldLegend className="float-left mb-2.5 font-heading text-xs font-semibold tracking-tight text-foreground">
        {title}
      </FieldLegend>
      <div className={cn("flex min-w-0 flex-col gap-2.5", className)}>{children}</div>
    </FieldSet>
  );
}
