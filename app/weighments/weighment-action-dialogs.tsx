"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { DialogIconBadge, FormErrorBanner, FormRequiredNotice } from "@/components/form-primitives";
import { formatDateTime, getErrorMessage } from "@/lib/utils";
import { correctPlateSchema } from "@/lib/validation/helpers";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Cancel01Icon,
  CheckmarkCircle02Icon,
  Edit01Icon,
  InformationCircleIcon,
} from "@hugeicons/core-free-icons";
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
  const [vehicleNumber, setVehicleNumber] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !weighment) return;

    setVehicleNumber(weighment.vehicle_number);
    setValidationError(null);
    setSubmitError(null);
  }, [open, weighment]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!weighment) return;

    setValidationError(null);
    setSubmitError(null);

    const parsed = correctPlateSchema.safeParse(vehicleNumber);
    if (!parsed.success) {
      setValidationError(parsed.error.issues[0]?.message ?? "Invalid vehicle number.");
      return;
    }

    if (parsed.data === weighment.vehicle_number) {
      setValidationError("New vehicle number must be different from the current plate.");
      return;
    }

    setIsSubmitting(true);
    try {
      await axios.patch("/api/weighments/automatic", {
        id: weighment.id,
        vehicle_number: parsed.data,
      });
      toast.add({
        type: "success",
        title: "Plate updated",
        description: `Weighment #${weighment.id} updated to ${parsed.data}.`,
      });
      onSuccess();
      onOpenChange(false);
    } catch (err: unknown) {
      const msg = getErrorMessage(err, "Failed to update vehicle plate.");
      setSubmitError(msg);
      toast.add({
        type: "error",
        title: "Plate correction failed",
        description: msg,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <DialogHeader>
            <div className="flex items-center gap-2.5">
              <DialogIconBadge icon={Edit01Icon} />
              <DialogTitle>Correct Vehicle Plate</DialogTitle>
            </div>
            <DialogDescription className="text-xs">
              Saving changes the vehicle registration number on weighment #{weighment?.id} and on
              both of its linked entries below.
            </DialogDescription>
          </DialogHeader>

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
                    <span className="text-2xs text-muted-foreground">
                      {formatDateTime(entry.time)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {(userRole === "operator" || userRole === "manager") && (
            <div className="flex items-start gap-2.5 rounded-md border border-border bg-muted/40 p-2.5 text-xs text-muted-foreground">
              <HugeiconsIcon
                icon={InformationCircleIcon}
                className="mt-0.5 size-3.5 shrink-0 text-primary"
              />
              <span className="text-2xs/relaxed">
                As {userRole === "manager" ? "a Manager" : "an Operator"}, you can only edit this
                plate once. Further edits require an Administrator.
              </span>
            </div>
          )}

          <FormRequiredNotice />
          <Field data-invalid={!!validationError || undefined}>
            <FieldLabel htmlFor="correct-plate-input">
              <span>New Vehicle Number</span>
              <span className="text-destructive font-semibold" aria-hidden="true">
                *
              </span>
            </FieldLabel>
            <Input
              id="correct-plate-input"
              value={vehicleNumber}
              onChange={(e) => {
                setVehicleNumber(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder="e.g. MH12AB1234"
              disabled={isSubmitting}
              aria-invalid={!!validationError || undefined}
              className="font-mono uppercase"
              autoComplete="off"
            />
            {validationError && <FieldError errors={[{ message: validationError }]} />}
          </Field>

          <FormErrorBanner error={submitError} />

          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
              className="h-8 text-xs"
            >
              <HugeiconsIcon
                icon={Cancel01Icon}
                className="size-3.5 text-muted-foreground"
                data-icon="inline-start"
              />
              <span>Cancel</span>
            </Button>
            <Button type="submit" size="sm" disabled={isSubmitting} className="h-8 gap-1.5 text-xs">
              {isSubmitting ? (
                <Spinner className="size-3.5" data-icon="inline-start" />
              ) : (
                <HugeiconsIcon
                  icon={CheckmarkCircle02Icon}
                  className="size-3.5"
                  data-icon="inline-start"
                />
              )}
              <span>Update Plate</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
