"use client";

import axios from "axios";
import { toast } from "@/components/ui/toast";
import { CorrectPlateDialogShell } from "@/components/correct-plate-dialog";
import { formatDateTime } from "@/lib/utils";
import type { UserRole } from "@/app/users/types";
import type { Weighment } from "./types";

export interface CorrectPlateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  weighment: Weighment | null;
  userRole?: UserRole | null;
  onSuccess: () => void;
}

export function CorrectPlateDialog({
  open,
  onOpenChange,
  weighment,
  userRole,
  onSuccess,
}: CorrectPlateDialogProps) {
  const handleSubmitPlate = async (newPlate: string, reason: string) => {
    if (!weighment) return;
    await axios.patch("/api/weighments/automatic", {
      id: weighment.id,
      vehicle_number: newPlate,
      reason,
    });
    toast.add({
      type: "success",
      title: "Plate updated",
      description: `Weighment #${weighment.id} updated to ${newPlate}.`,
    });
    onSuccess();
  };

  return (
    <CorrectPlateDialogShell
      open={open}
      onOpenChange={onOpenChange}
      recordKey={weighment?.id ?? null}
      currentPlate={weighment?.vehicle_number ?? null}
      description={`Saving changes the vehicle registration number on weighment #${weighment?.id} and on both of its linked entries below.`}
      inputId="correct-plate-input"
      userRole={userRole}
      onSubmitPlate={handleSubmitPlate}
    >
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-foreground">Linked Entries</span>
        {weighment && (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {[
              {
                label: "In Entry",
                id: weighment.in_entry_id,
                weight: weighment.type === "outbound" ? weighment.tare : weighment.gross,
                centerId: weighment.in_center_id,
                centerName: weighment.in_center_name,
                time: weighment.in_time,
              },
              {
                label: "Out Entry",
                id: weighment.out_entry_id,
                weight: weighment.type === "outbound" ? weighment.gross : weighment.tare,
                centerId: weighment.out_center_id,
                centerName: weighment.out_center_name,
                time: weighment.out_time,
              },
            ].map((entry) => (
              <div
                key={entry.label}
                className="flex flex-col gap-1 rounded-md border bg-muted/30 p-2.5 text-xs"
              >
                <div className="flex items-center justify-between text-2xs text-muted-foreground">
                  <span>{entry.label}</span>
                  <span className="font-mono">#{entry.id}</span>
                </div>
                <span className="font-mono font-semibold text-foreground">
                  {weighment.vehicle_number}
                </span>
                <span className="font-mono text-2xs text-muted-foreground">
                  {Number(entry.weight).toLocaleString()} kg
                </span>
                <span className="text-2xs text-muted-foreground">
                  <span className="font-mono">#{entry.centerId}</span> {entry.centerName}
                </span>
                <span className="text-2xs text-muted-foreground">{formatDateTime(entry.time)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </CorrectPlateDialogShell>
  );
}
