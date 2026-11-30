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
import { getErrorMessage } from "@/lib/utils";
import { correctPlateSchema } from "@/lib/validation/helpers";
import type { UserRole } from "@/app/users/types";
import type { AutomaticEntry } from "./types";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  AlertCircleIcon,
  Cancel01Icon,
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
      const { data: response } = await axios.patch<{ data: { weighment_ids: number[] } }>(
        "/api/entries/automatic",
        {
          id: entry.id,
          vehicle_number: parsed.data,
        },
      );
      const weighmentIds = response.data.weighment_ids;
      toast.add({
        type: "success",
        title: "Plate updated",
        description:
          weighmentIds.length > 0
            ? `Entry #${entry.id} updated to ${parsed.data} and re-matched into Weighment ${weighmentIds.map((id) => `#${id}`).join(", ")}.`
            : `Entry #${entry.id} updated to ${parsed.data} and is now unlinked.`,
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
              {isLinked
                ? `Update the vehicle registration number for Entry #${entry?.id} only. Paired Entry #${entry?.linked_entry_id} keeps its plate.`
                : `Update the vehicle registration number for unlinked automatic Entry #${entry?.id}. It will be paired automatically if an unlinked entry with the new plate exists.`}
            </DialogDescription>
          </DialogHeader>

          {entry && (
            <div className="flex flex-col gap-2">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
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
                      {entry.linked_entry_vehicle_number}
                    </span>
                    <span className="font-mono text-2xs text-muted-foreground">
                      {Number(entry.linked_entry_weight).toLocaleString()} kg •{" "}
                      {entry.linked_entry_center_name}
                    </span>
                    <span className="text-2xs text-muted-foreground">
                      Weighment #{entry.weighment_id} ·{" "}
                      <span className="capitalize">{entry.weighment_type ?? "paired"}</span>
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
                    Only Entry <span className="font-mono font-semibold">#{entry.id}</span>&apos;s
                    plate changes. Weighment{" "}
                    <span className="font-mono font-semibold">#{entry.weighment_id}</span> will be
                    removed and both entries re-matched by plate. If both plates are wrong, correct
                    the weighment instead.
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

          <FormRequiredNotice />
          <Field data-invalid={!!validationError || undefined}>
            <FieldLabel htmlFor="correct-entry-plate-input">
              <span>New Vehicle Number</span>
              <span className="text-destructive font-semibold" aria-hidden="true">
                *
              </span>
            </FieldLabel>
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
