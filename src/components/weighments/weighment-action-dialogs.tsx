import { CorrectPlateDialog as CorrectPlateDialogBase } from "@/components/records/plate/correct-plate-dialog";
import { formatDateTime, formatNumber } from "@/lib/utils";
import type { UserRole } from "@/schemas/users";
import type { Weighment } from "@/schemas/weighments";

interface CorrectPlateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  weighment: Weighment | null;
  userRole?: UserRole | null;
}

/** The shared plate dialog (it does its own PATCH), with the two entries the plate also changes. */
export function CorrectPlateDialog({
  open,
  onOpenChange,
  weighment,
  userRole,
}: CorrectPlateDialogProps) {
  return (
    <CorrectPlateDialogBase
      open={open}
      onOpenChange={onOpenChange}
      kind="weighment"
      recordId={weighment?.id ?? null}
      currentPlate={weighment?.vehicle_number ?? null}
      description={`Saving changes the vehicle registration number on weighment #${weighment?.id} and on both of its linked entries below.`}
      userRole={userRole}
      successDescription={(newPlate) => `Weighment #${weighment?.id} updated to ${newPlate}.`}
    >
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-foreground">Linked Entries</span>
        {weighment && (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {[
              {
                label: "In Entry",
                id: weighment.in_entry_id,
                weight: weighment.in_weight,
                centerId: weighment.in_center_id,
                centerName: weighment.in_center_name,
                time: weighment.in_time,
              },
              {
                label: "Out Entry",
                id: weighment.out_entry_id,
                weight: weighment.out_weight,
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
                  {formatNumber(entry.weight)} kg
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
    </CorrectPlateDialogBase>
  );
}
