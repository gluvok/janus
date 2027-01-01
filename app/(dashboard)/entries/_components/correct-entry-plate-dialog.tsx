"use client";

import { http } from "@/lib/http";
import { toast } from "@/components/ui/toast";
import { CorrectPlateDialogShell } from "@/components/records/plate/correct-plate-dialog";
import {
  describeRematch,
  type PlateCorrectionResult,
} from "@/components/records/plate/plate-correction-result";
import type { AllowedPlateEditPolicy } from "@/lib/rbac";
import type { UserRole } from "@/lib/schemas/users";
import { EntryPairing } from "@/components/records/details/entry-pairing";
import type { AutomaticEntry } from "@/lib/schemas/entries";
import { partnerDirection, weighmentSide } from "@/lib/schemas/weighments/sides";
import { Callout } from "@/components/dialogs/callout";
import { AlertCircleIcon } from "@hugeicons/core-free-icons";

interface CorrectEntryPlateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entry: AutomaticEntry;
  policy: AllowedPlateEditPolicy;
  userRole: UserRole;
  onSuccess: () => void;
}

export function CorrectEntryPlateDialog({
  open,
  onOpenChange,
  entry,
  policy,
  userRole,
  onSuccess,
}: CorrectEntryPlateDialogProps) {
  const { weighment } = entry;
  const isLinked = weighment !== null;

  const description = isLinked
    ? `Update the vehicle registration number for Entry #${entry.id} only. Paired Entry #${weighmentSide(weighment, partnerDirection(weighment, entry.id)).entryId} keeps its plate.`
    : `Update the vehicle registration number for unlinked automatic Entry #${entry.id}. The new plate’s readings are then paired again in the order they were taken.`;

  const handleSubmitPlate = async (newPlate: string, reason: string) => {
    const { data: response } = await http.patch<{ data: PlateCorrectionResult }>(
      "/api/entries/automatic",
      { id: entry.id, vehicle_number: newPlate, reason },
    );
    const unmatched = isLinked ? " No new weighment was formed." : " It is still unlinked.";
    const rematch =
      describeRematch(response.data) + (response.data.weighment_ids.length > 0 ? "" : unmatched);
    toast.add({
      type: "success",
      title: "Plate Updated",
      description: `Entry #${entry.id} updated to ${newPlate}.${rematch}`,
    });
    onSuccess();
  };

  return (
    <CorrectPlateDialogShell
      open={open}
      onOpenChange={onOpenChange}
      currentPlate={entry.vehicle_number}
      description={description}
      policy={policy}
      userRole={userRole}
      onSubmitPlate={handleSubmitPlate}
    >
      <div className="flex flex-col gap-2">
        <EntryPairing entry={entry} />

        {isLinked ? (
          <Callout
            icon={AlertCircleIcon}
            iconClassName="text-warning"
            tone="warning"
            className="text-xs/relaxed"
          >
            Only Entry{" "}
            <span className="font-mono font-semibold tabular-nums" translate="no">
              #{entry.id}
            </span>
            ’s plate changes. Weighment{" "}
            <span className="font-mono font-semibold tabular-nums" translate="no">
              #{weighment.id}
            </span>{" "}
            will be marked split and kept as a record, and the readings of both plates paired again
            in the order they were taken, which can split other weighments too. If both plates are
            wrong, correct the weighment instead.
          </Callout>
        ) : null}
      </div>
    </CorrectPlateDialogShell>
  );
}
