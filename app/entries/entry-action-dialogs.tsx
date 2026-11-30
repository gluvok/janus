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
import { DialogIconBadge, FormErrorBanner } from "@/components/form-primitives";
import { getErrorMessage } from "@/lib/utils";
import { correctPlateSchema } from "@/lib/validation/helpers";
import type { UserRole } from "@/app/users/types";
import type { AutomaticEntry } from "./types";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  AlertCircleIcon,
  CheckmarkCircle02Icon,
  Edit01Icon,
  InformationCircleIcon,
} from "@hugeicons/core-free-icons";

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
  const [vehicleNumber, setVehicleNumber] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !entry) return;

    setVehicleNumber(entry.vehicle_number);
    setValidationError(null);
    setSubmitError(null);
  }, [open, entry]);

  const isLinked = entry !== null && entry.weighment_id !== null;
  const isOnceOnly = userRole === "operator" || userRole === "manager";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!entry) return;

    setValidationError(null);
    setSubmitError(null);

    const parsed = correctPlateSchema.safeParse(vehicleNumber);
    if (!parsed.success) {
      setValidationError(parsed.error.issues[0]?.message ?? "Invalid vehicle number.");
      return;
    }

    if (parsed.data === entry.vehicle_number) {
      setValidationError("New vehicle number must be different from the current plate.");
      return;
    }

    setIsSubmitting(true);
    try {
      await axios.patch("/api/entries/automatic", {
        id: entry.id,
        vehicle_number: parsed.data,
      });
      toast.add({
        type: "success",
        title: "Plate updated",
        description: isLinked
          ? `Entry #${entry.id}, Weighment #${entry.weighment_id}, and Entry #${entry.linked_entry_id} updated to ${parsed.data}.`
          : `Entry #${entry.id} updated to ${parsed.data}.`,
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
          <DialogHeader className="gap-2">
            <DialogIconBadge icon={Edit01Icon} />
            <DialogTitle>Correct Vehicle Plate</DialogTitle>
            <DialogDescription className="text-xs">
              {isLinked
                ? `Update the vehicle registration number for Entry #${entry?.id}, its linked Weighment #${entry?.weighment_id}, and paired Entry #${entry?.linked_entry_id}.`
                : `Update the vehicle registration number for unlinked automatic Entry #${entry?.id}.`}
            </DialogDescription>
          </DialogHeader>

          {entry && (
            <div className="flex flex-col gap-2">
              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1 rounded-md border bg-muted/30 p-2.5 text-xs">
                  <div className="flex items-center justify-between text-2xs text-muted-foreground">
                    <span>Selected Entry</span>
                    <span className="font-mono">#{entry.id}</span>
                  </div>
                  <span className="font-mono font-semibold text-foreground">
                    {entry.vehicle_number}
                  </span>
                  <span className="font-mono text-2xs text-muted-foreground">
                    {Number(entry.weight).toLocaleString()} kg • {entry.center_name}
                  </span>
                </div>

                {isLinked && entry.linked_entry_id !== null ? (
                  <div className="flex flex-col gap-1 rounded-md border bg-muted/30 p-2.5 text-xs">
                    <div className="flex items-center justify-between text-2xs text-muted-foreground">
                      <span>Paired Entry</span>
                      <span className="font-mono">#{entry.linked_entry_id}</span>
                    </div>
                    <span className="font-mono font-semibold text-foreground">
                      Weighment #{entry.weighment_id}
                    </span>
                    <span className="text-2xs text-muted-foreground capitalize">
                      {entry.weighment_type ?? "paired"}
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-col justify-center gap-1 rounded-md border border-dashed bg-muted/20 p-2.5 text-xs">
                    <span className="text-2xs font-medium text-muted-foreground">Linkage</span>
                    <span className="text-2xs text-muted-foreground">
                      Unlinked standalone entry
                    </span>
                  </div>
                )}
              </div>

              {isLinked && (
                <div className="flex items-start gap-2.5 rounded-md border border-warning/25 bg-warning/10 p-2.5 text-xs text-foreground">
                  <HugeiconsIcon
                    icon={AlertCircleIcon}
                    className="mt-0.5 size-3.5 shrink-0 text-warning"
                  />
                  <span className="text-2xs/relaxed">
                    Entry <span className="font-mono font-semibold">#{entry.id}</span> is linked to
                    Weighment <span className="font-mono font-semibold">#{entry.weighment_id}</span>{" "}
                    and paired Entry{" "}
                    <span className="font-mono font-semibold">#{entry.linked_entry_id}</span>.
                    Saving will atomically update the plate across all three records.
                  </span>
                </div>
              )}

              {isOnceOnly && (
                <div className="flex items-start gap-2.5 rounded-md border border-border bg-muted/40 p-2.5 text-xs text-muted-foreground">
                  <HugeiconsIcon
                    icon={InformationCircleIcon}
                    className="mt-0.5 size-3.5 shrink-0 text-primary"
                  />
                  <span className="text-2xs/relaxed">
                    As {userRole === "manager" ? "a Manager" : "an Operator"}, you can only edit
                    this plate once. Further edits require an Administrator.
                  </span>
                </div>
              )}
            </div>
          )}

          <Field data-invalid={!!validationError || undefined}>
            <FieldLabel htmlFor="correct-entry-plate-input">New Vehicle Number</FieldLabel>
            <Input
              id="correct-entry-plate-input"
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
              Cancel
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
