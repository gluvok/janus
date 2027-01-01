"use client";

import { http } from "@/lib/http";
import { toast } from "@/components/ui/toast";
import { CorrectPlateDialogShell } from "@/components/records/plate/correct-plate-dialog";
import {
  describeRematch,
  type PlateCorrectionResult,
} from "@/components/records/plate/plate-correction-result";
import { formatDateTime, formatNumber } from "@/lib/utils";
import type { AllowedPlateEditPolicy } from "@/lib/rbac";
import type { UserRole } from "@/lib/schemas/users";
import type { AutomaticWeighment } from "@/lib/schemas/weighments";
import { weighmentSide, type WeighmentSide } from "@/lib/schemas/weighments/sides";
import { DIRECTION_META } from "@/lib/record-types";

/** One of the weighment's entries, which the correction re-plates too. */
function LinkedEntryCard({
  label,
  vehicleNumber,
  side,
}: {
  label: string;
  vehicleNumber: string;
  side: WeighmentSide;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-md border bg-muted/30 p-2.5 text-xs">
      <div className="flex items-center justify-between text-2xs text-muted-foreground">
        <span>{label}</span>
        <span className="font-mono tabular-nums">#{side.entryId}</span>
      </div>
      <span translate="no" className="font-mono font-semibold text-foreground">
        {vehicleNumber}
      </span>
      <span className="whitespace-nowrap font-mono text-2xs tabular-nums text-muted-foreground">
        {formatNumber(side.weight)}
        {"\u00A0"}kg
      </span>
      <span className="text-2xs text-muted-foreground wrap-break-word">
        <span translate="no">
          <span className="font-mono tabular-nums">#{side.center.id}</span> {side.center.name}
        </span>
      </span>
      <span className="text-2xs tabular-nums text-muted-foreground">
        {formatDateTime(side.time)}
      </span>
    </div>
  );
}

interface CorrectWeighmentPlateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  weighment: AutomaticWeighment;
  policy: AllowedPlateEditPolicy;
  userRole: UserRole;
  onSuccess: () => void;
}

export function CorrectWeighmentPlateDialog({
  open,
  onOpenChange,
  weighment,
  policy,
  userRole,
  onSuccess,
}: CorrectWeighmentPlateDialogProps) {
  const handleSubmitPlate = async (newPlate: string, reason: string) => {
    const { data: response } = await http.patch<{ data: PlateCorrectionResult }>(
      "/api/weighments/automatic",
      { id: weighment.id, vehicle_number: newPlate, reason },
    );
    toast.add({
      type: "success",
      title: "Plate Updated",
      description: `Weighment #${weighment.id} updated to ${newPlate}.${describeRematch(response.data)}`,
    });
    onSuccess();
  };

  return (
    <CorrectPlateDialogShell
      open={open}
      onOpenChange={onOpenChange}
      currentPlate={weighment.vehicle_number}
      description={`Saving changes the vehicle registration number on Weighment #${weighment.id} and on both of its linked entries below. The readings of both plates are then paired again in the order they were taken, which can split this weighment and others.`}
      policy={policy}
      userRole={userRole}
      onSubmitPlate={handleSubmitPlate}
    >
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-foreground">Linked Entries</span>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {(["in", "out"] as const).map((direction) => (
            <LinkedEntryCard
              key={direction}
              label={`${DIRECTION_META[direction].label} Entry`}
              vehicleNumber={weighment.vehicle_number}
              side={weighmentSide(weighment, direction)}
            />
          ))}
        </div>
      </div>
    </CorrectPlateDialogShell>
  );
}
