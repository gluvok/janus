import { HugeiconsIcon } from "@hugeicons/react";
import type { FacetedFilterOption } from "@/lib/table/filter-helpers";
import { cn } from "@/lib/utils";

/** An option's icon, or else its mono "#id", then its label: in a picked chip or a list row. */
export function FilterOptionLabel({
  option,
  size,
}: {
  option: FacetedFilterOption;
  size: "chip" | "item";
}) {
  const isChip = size === "chip";
  return (
    <div className={cn("flex min-w-0 items-center", isChip ? "gap-1" : "gap-1.5")}>
      {option.icon ? (
        <HugeiconsIcon
          icon={option.icon}
          className={cn("shrink-0 text-muted-foreground", isChip ? "size-3" : "size-3.5")}
          aria-hidden="true"
        />
      ) : option.idPrefix ? (
        <span className={cn("shrink-0 text-muted-foreground font-mono", !isChip && "tabular-nums")}>
          {option.idPrefix}
        </span>
      ) : null}
      <span className={isChip ? "truncate" : "min-w-0 wrap-break-word"}>{option.label}</span>
    </div>
  );
}
