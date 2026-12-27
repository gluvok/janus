import type * as React from "react";
import { FieldLegend, FieldSet } from "@/components/ui/field";
import { cn } from "@/lib/utils";

/** A titled group of fields in a document form, its title beside the fields when wide enough. */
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
    <FieldSet className="gap-0 border-t border-border/80 pt-6 first:border-t-0 first:pt-0 @2xl:grid @2xl:grid-cols-[11rem_minmax(0,1fr)] @2xl:gap-x-8">
      {/* Unfloated, a legend sits on the border and ignores the grid. */}
      <FieldLegend className="float-left mb-4 font-heading text-sm font-semibold tracking-tight text-foreground @2xl:mb-0">
        {title}
      </FieldLegend>
      <div className={cn("flex min-w-0 flex-col gap-4", className)}>{children}</div>
    </FieldSet>
  );
}
