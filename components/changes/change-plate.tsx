import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowRight02Icon } from "@hugeicons/core-free-icons";
import type { RecordChange } from "@/lib/schemas/changelog";

/** "OLD → NEW" for a plate correction; nothing for a void, which leaves the plate alone. */
export function ChangelogPlate({
  change,
}: {
  change: Pick<RecordChange, "old_vehicle_number" | "new_vehicle_number">;
}) {
  if (change.old_vehicle_number === null || change.new_vehicle_number === null) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-1 font-mono text-xs">
      <span className="text-muted-foreground line-through">{change.old_vehicle_number}</span>
      <HugeiconsIcon icon={ArrowRight02Icon} className="size-3 shrink-0 text-muted-foreground" />
      <span className="font-semibold text-foreground">{change.new_vehicle_number}</span>
    </span>
  );
}
