import type * as React from "react";
import { FieldLegend, FieldSet } from "@/components/ui/field";
import { cn } from "@/lib/utils";

/** A titled group of fields in a document form, its title beside the fields on a wide screen. */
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
    <FieldSet className="gap-0 border-t border-border pt-6 lg:grid lg:grid-cols-[10rem_minmax(0,1fr)] lg:gap-x-8">
      {/* Unfloated, a legend sits on the border and ignores the grid. */}
      <FieldLegend className="float-left mb-4 font-heading font-semibold tracking-tight">
        {title}
      </FieldLegend>
      <div className={cn("flex min-w-0 flex-col gap-4", className)}>{children}</div>
    </FieldSet>
  );
}
