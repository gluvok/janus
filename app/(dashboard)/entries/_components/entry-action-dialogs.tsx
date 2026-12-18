"use client";

import { http } from "@/lib/http";
import { toast } from "@/components/ui/toast";
import { CorrectPlateDialogShell } from "@/components/records/plate/correct-plate-dialog";
import type { UserRole } from "@/lib/schemas/users";
import { EntryPairing } from "@/components/records/entry-pairing";
import type { AutomaticEntry } from "@/lib/schemas/entries";
import { Callout } from "@/components/dialogs/callout";
import { AlertCircleIcon } from "@hugeicons/core-free-icons";

interface CorrectEntryPlateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entry: AutomaticEntry | null;
  userRole?: UserRole | null;
  onSuccess: () => void;
}

export function CorrectEntryPlateDialog({
  open,
  onOpenChange,
  entry,
  userRole,
  onSuccess,
}: CorrectEntryPlateDialogProps) {
  const isLinked = entry !== null && entry.weighment_id !== null;

  const description = isLinked
    ? `Update the vehicle registration number for Entry #${entry?.id} only. Paired Entry #${entry?.linked_entry_id} keeps its plate.`
    : `Update the vehicle registration number for unlinked automatic Entry #${entry?.id}. It will be paired automatically if an unlinked entry with the new plate exists.`;

  const handleSubmitPlate = async (newPlate: string, reason: string) => {
    if (!entry) return;
    const { data: response } = await http.patch<{ data: { weighment_ids: number[] } }>(
      "/api/entries/automatic",
      {
        id: entry.id,
        vehicle_number: newPlate,
        reason,
      },
    );
    // The ids are every weighment the re-match formed, which may pair the former partner rather
    // than this entry, so the toast doesn't say which entry is in which.
    const weighmentIds = response.data.weighment_ids;
    const split = isLinked ? ` Weighment #${entry.weighment_id} was split.` : "";
    const rematch =
      weighmentIds.length > 0
        ? ` Re-matching created Weighment ${weighmentIds.map((id) => `#${id}`).join(", ")}.`
        : isLinked
          ? " No new weighment was formed."
          : " It is still unlinked.";
    toast.add({
      type: "success",
      title: "Plate updated",
      description: `Entry #${entry.id} updated to ${newPlate}.${split}${rematch}`,
    });
    onSuccess();
  };

  return (
    <CorrectPlateDialogShell
      open={open}
      onOpenChange={onOpenChange}
      currentPlate={entry?.vehicle_number ?? null}
      description={description}
      userRole={userRole}
      onSubmitPlate={handleSubmitPlate}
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
    </CorrectPlateDialogShell>
  );
}
