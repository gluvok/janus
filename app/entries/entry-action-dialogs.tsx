"use client";

import axios from "axios";
import { toast } from "@/components/ui/toast";
import { CorrectPlateDialogShell } from "@/components/correct-plate-dialog";
import type { UserRole } from "@/app/users/types";
import { EntryPairing } from "@/components/entry-pairing";
import type { AutomaticEntry } from "./types";
import { HugeiconsIcon } from "@hugeicons/react";
import { AlertCircleIcon } from "@hugeicons/core-free-icons";

export interface CorrectEntryPlateDialogProps {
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
    const { data: response } = await axios.patch<{ data: { weighment_ids: number[] } }>(
      "/api/entries/automatic",
      {
        id: entry.id,
        vehicle_number: newPlate,
        reason,
      },
    );
    const weighmentIds = response.data.weighment_ids;
    toast.add({
      type: "success",
      title: "Plate updated",
      description:
        weighmentIds.length > 0
          ? `Entry #${entry.id} updated to ${newPlate} and re-matched into Weighment ${weighmentIds.map((id) => `#${id}`).join(", ")}.`
          : `Entry #${entry.id} updated to ${newPlate} and is now unlinked.`,
    });
    onSuccess();
  };

  return (
    <CorrectPlateDialogShell
      open={open}
      onOpenChange={onOpenChange}
      recordKey={entry?.id ?? null}
      currentPlate={entry?.vehicle_number ?? null}
      description={description}
      inputId="correct-entry-plate-input"
      userRole={userRole}
      onSubmitPlate={handleSubmitPlate}
    >
      {entry && (
        <div className="flex flex-col gap-2">
          <EntryPairing entry={entry} />

          {isLinked && (
            <div className="flex items-start gap-2.5 rounded-md border border-warning/25 bg-warning/10 p-2.5 text-xs text-foreground">
              <HugeiconsIcon
                icon={AlertCircleIcon}
                className="mt-0.5 size-3.5 shrink-0 text-warning"
              />
              <span className="text-2xs/relaxed">
                Only Entry <span className="font-mono font-semibold">#{entry.id}</span>&apos;s plate
                changes. Weighment{" "}
                <span className="font-mono font-semibold">#{entry.weighment_id}</span> will be
                removed and both entries re-matched by plate. If both plates are wrong, correct the
                weighment instead.
              </span>
            </div>
          )}
        </div>
      )}
    </CorrectPlateDialogShell>
  );
}
