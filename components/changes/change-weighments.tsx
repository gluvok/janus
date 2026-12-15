import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowRight02Icon } from "@hugeicons/core-free-icons";
import type { RecordChange } from "@/lib/schemas/changes";

/** "#12", or "Unlinked" for an entry that wasn't in a weighment. */
export function weighmentLabel(id: number | null): string {
  return id === null ? "Unlinked" : `#${id}`;
}

/**
 * "#old → #new": the weighment the entry was in before the change and the one it is in after.
 * A change that kept the entry where it was shows that weighment once.
 */
export function formatWeighmentMove(
  change: Pick<RecordChange, "weighment_id" | "new_weighment_id">,
): string {
  if (change.weighment_id === change.new_weighment_id) return weighmentLabel(change.weighment_id);
  return `${weighmentLabel(change.weighment_id)} → ${weighmentLabel(change.new_weighment_id)}`;
}

/**
 * The weighment line of a change: where the entry was and where it is now. Nothing when the
 * entry was unpaired before and after.
 */
export function ChangeWeighments({
  change,
}: {
  change: Pick<RecordChange, "weighment_id" | "new_weighment_id">;
}) {
  const { weighment_id: before, new_weighment_id: after } = change;
  if (before === null && after === null) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-1 text-2xs text-muted-foreground">
      Weighment
      <span className="inline-flex items-center gap-1 font-mono">
        {weighmentLabel(before)}
        {before !== after && (
          <>
            <HugeiconsIcon icon={ArrowRight02Icon} className="size-3 shrink-0" />
            {weighmentLabel(after)}
          </>
        )}
      </span>
    </span>
  );
}

/**
 * The partner entry whose plate correction split a weighment, from the split weighment's own
 * entries; null when the weighment isn't known.
 */
export function splitPartnerEntryId(
  entryId: number,
  weighment: { in_entry_id: number; out_entry_id: number } | null,
): number | null {
  if (weighment === null) return null;
  return weighment.in_entry_id === entryId ? weighment.out_entry_id : weighment.in_entry_id;
}
