import { HugeiconsIcon } from "@hugeicons/react";
import type { AppIcon } from "@/lib/icons";

export function ChartEmptyState({ title, icon }: { title: string; icon: AppIcon }) {
  return (
    <div className="mx-auto flex size-48 shrink-0 flex-col items-center justify-center gap-2 rounded-full border border-dashed border-border p-6 text-center">
      <HugeiconsIcon icon={icon} className="size-6 text-muted-foreground" aria-hidden="true" />
      <p className="text-xs font-medium text-foreground">No {title.toLowerCase()} in these dates</p>
      <p className="text-2xs text-muted-foreground">Pick other dates to see activity.</p>
    </div>
  );
}
