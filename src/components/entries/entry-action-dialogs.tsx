import { AlertCircleIcon } from "@hugeicons/core-free-icons";
import { Callout } from "@/components/dialogs/callout";
import { EntryPairing } from "@/components/records/entry-pairing";
import { CorrectPlateDialog } from "@/components/records/plate/correct-plate-dialog";
import type { AutomaticEntry } from "@/schemas/entries";
import type { UserRole } from "@/schemas/users";

interface CorrectEntryPlateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entry: AutomaticEntry | null;
  userRole?: UserRole | null;
}

/** Plate correction for an automatic entry; the shared dialog does the PATCH and the refresh. */
export function CorrectEntryPlateDialog({
  open,
  onOpenChange,
  entry,
  userRole,
}: CorrectEntryPlateDialogProps) {
  const isLinked = entry !== null && entry.weighment_id !== null;

  const description = isLinked
    ? `Update the vehicle registration number for Entry #${entry?.id} only. Paired Entry #${entry?.linked_entry_id} keeps its plate.`
    : `Update the vehicle registration number for unlinked automatic Entry #${entry?.id}. It will be paired automatically if an unlinked entry with the new plate exists.`;

  return (
    <CorrectPlateDialog
      open={open}
      onOpenChange={onOpenChange}
      kind="entry"
      recordId={entry?.id ?? null}
      currentPlate={entry?.vehicle_number ?? null}
      description={description}
      userRole={userRole}
      successDescription={(newPlate, weighmentIds) =>
        weighmentIds.length > 0
          ? `Entry #${entry?.id} updated to ${newPlate} and re-matched into Weighment ${weighmentIds.map((id) => `#${id}`).join(", ")}.`
          : `Entry #${entry?.id} updated to ${newPlate} and is now unlinked.`
      }
    >
      {entry && (
        <div className="flex flex-col gap-2">
          <EntryPairing entry={entry} />

          {isLinked && (
            <Callout
              icon={AlertCircleIcon}
              iconClassName="text-warning"
              tone="warning"
              className="text-2xs/relaxed"
            >
              Only Entry <span className="font-mono font-semibold">#{entry.id}</span>&apos;s plate
              changes. Weighment{" "}
              <span className="font-mono font-semibold">#{entry.weighment_id}</span> will be marked
              split and kept as a record, and both entries re-matched by plate. If both plates are
              wrong, correct the weighment instead.
            </Callout>
          )}
        </div>
      )}
    </CorrectPlateDialog>
  );
}
