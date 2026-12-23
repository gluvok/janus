import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowRight02Icon } from "@hugeicons/core-free-icons";
import type { RecordChange } from "@/lib/schemas/changes";
import { plateLabel } from "@/lib/schemas/entries";

/** "OLD → NEW" for a plate correction; nothing for a void, which leaves the plate alone. */
export function ChangePlate({
  change,
}: {
  change: Pick<RecordChange, "old_vehicle_number" | "new_vehicle_number">;
}) {
  if (change.old_vehicle_number === null || change.new_vehicle_number === null) return null;
  return (
    <span className="relative inline-flex flex-wrap items-center gap-1 font-mono">
      <span className="font-normal text-muted-foreground line-through">
        {plateLabel(change.old_vehicle_number)}
      </span>
      <HugeiconsIcon
        icon={ArrowRight02Icon}
        className="size-[1em] shrink-0 text-muted-foreground"
      />
      <span className="sr-only">to</span>
      <span className="font-semibold text-foreground">{plateLabel(change.new_vehicle_number)}</span>
    </span>
  );
}
