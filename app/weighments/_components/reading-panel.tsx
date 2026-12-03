"use client";

import type { Control } from "react-hook-form";
import { FieldGroup } from "@/components/ui/field";
import type { FacetedFilterOption } from "@/components/data-table";
import { ReadingFields } from "@/components/records/reading-fields";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDownRight01Icon, ArrowUpRight01Icon } from "@hugeicons/core-free-icons";
import type { CreateManualWeighmentInput } from "@/lib/schemas/weighments";
import { cn } from "@/lib/utils";

interface ReadingPanelProps {
  direction: "in" | "out";
  control: Control<CreateManualWeighmentInput>;
  centerOptions: FacetedFilterOption[];
  disabled: boolean;
  onCompressingChange: (isCompressing: boolean) => void;
}

/** Center, weight and photos for one of the weighment's two readings. */
export function ReadingPanel({
  direction,
  control,
  centerOptions,
  disabled,
  onCompressingChange,
}: ReadingPanelProps) {
  const isIn = direction === "in";
  const titleId = `manual-${direction}-panel-title`;

  return (
    <section
      aria-labelledby={titleId}
      className="flex min-w-0 flex-col rounded-lg border border-border/75 bg-card"
    >
      <header className="flex items-center gap-2.5 border-b border-border/60 px-3 py-2.5">
        <span
          className={cn(
            "flex size-7 shrink-0 items-center justify-center rounded-md border",
            isIn
              ? "border-primary/25 bg-primary/10 text-primary"
              : "border-terracotta/25 bg-terracotta/10 text-terracotta",
          )}
        >
          <HugeiconsIcon
            icon={isIn ? ArrowDownRight01Icon : ArrowUpRight01Icon}
            className="size-4"
          />
        </span>
        <div className="flex min-w-0 flex-col">
          <h3 id={titleId} className="text-xs font-semibold text-foreground">
            {isIn ? "In reading" : "Out reading"}
          </h3>
          <p className="text-2xs text-muted-foreground">
            {isIn ? "When the vehicle arrives" : "When the vehicle leaves"}
          </p>
        </div>
      </header>
      <FieldGroup className="gap-3 p-3">
        <ReadingFields
          control={control}
          names={{
            center: `${direction}_center_id` as const,
            weight: `${direction}_weight` as const,
            images: `${direction}_images` as const,
          }}
          imagesId={`manual-${direction}-images`}
          centerOptions={centerOptions}
          disabled={disabled}
          onCompressingChange={onCompressingChange}
        />
      </FieldGroup>
    </section>
  );
}
