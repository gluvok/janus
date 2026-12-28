"use client";

import type * as React from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { AppIcon } from "@/lib/icons";
import { cn } from "@/lib/utils";

interface SegmentedOption<T extends string> {
  value: T;
  icon: AppIcon;
}

/** A row of buttons with exactly one pressed, which shows in the primary colour. */
export function SegmentedToggle<T extends string, O extends SegmentedOption<T>>({
  value,
  onValueChange,
  options,
  renderLabel,
  ariaLabel,
  className,
  itemClassName,
}: {
  value: T;
  onValueChange: (value: T) => void;
  options: readonly O[];
  renderLabel: (option: O) => React.ReactNode;
  ariaLabel: string;
  className?: string;
  itemClassName?: string;
}) {
  return (
    <ToggleGroup
      variant="outline"
      size="sm"
      spacing={0}
      value={[value]}
      onValueChange={(values: unknown[]) => {
        // A toggle group lets the pressed item be clicked off; keep one always selected.
        const next = options.find((option) => option.value === values[0]);
        if (next) onValueChange(next.value);
      }}
      aria-label={ariaLabel}
      className={className}
    >
      {options.map((option) => (
        <ToggleGroupItem
          key={option.value}
          value={option.value}
          className={cn(
            "data-pressed:border-primary data-pressed:bg-primary data-pressed:text-primary-foreground data-pressed:hover:bg-primary data-pressed:hover:text-primary-foreground",
            itemClassName,
          )}
        >
          <HugeiconsIcon icon={option.icon} data-icon="inline-start" aria-hidden="true" />
          {renderLabel(option)}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
