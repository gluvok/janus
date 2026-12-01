"use client";

import type * as React from "react";
import { useEffect, useState } from "react";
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
import { Field, FieldDescription, FieldError } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { DialogIconBadge, FormErrorBanner, FormRequiredNotice } from "@/components/form-primitives";
import { RequiredFieldLabel } from "@/components/required-field-label";
import { getErrorMessage } from "@/lib/utils";
import {
  CHANGE_REASON_MAX_LENGTH,
  changeReasonSchema,
  correctPlateSchema,
} from "@/lib/validation/helpers";
import type { UserRole } from "@/app/users/types";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Cancel01Icon,
  CheckmarkCircle02Icon,
  Edit01Icon,
  InformationCircleIcon,
} from "@hugeicons/core-free-icons";

export interface CorrectPlateDialogShellProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  recordKey: number | null;
  currentPlate: string | null;
  description: string;
  inputId: string;
  userRole?: UserRole | null;
  onSubmitPlate: (newPlate: string, reason: string) => Promise<void>;
  children?: React.ReactNode;
}

/**
 * Shared dialog shell for automatic entry and weighment plate corrections.
 */
export function CorrectPlateDialogShell({
  open,
  onOpenChange,
  recordKey,
  currentPlate,
  description,
  inputId,
  userRole,
  onSubmitPlate,
  children,
}: CorrectPlateDialogShellProps) {
  const [vehicleNumber, setVehicleNumber] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!open || recordKey === null || currentPlate === null) return;

    setVehicleNumber(currentPlate);
    setValidationError(null);
    setReason("");
    setReasonError(null);
    setSubmitError(null);
  }, [open, recordKey, currentPlate]);

  const isOnceOnly = userRole === "operator" || userRole === "manager";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (recordKey === null || currentPlate === null) return;

    setValidationError(null);
    setReasonError(null);
    setSubmitError(null);

    const parsed = correctPlateSchema.safeParse(vehicleNumber);
    if (!parsed.success) {
      setValidationError(parsed.error.issues[0]?.message ?? "Invalid vehicle number.");
      return;
    }

    if (parsed.data === currentPlate) {
      setValidationError("New vehicle number must be different from the current plate.");
      return;
    }

    const parsedReason = changeReasonSchema.safeParse(reason);
    if (!parsedReason.success) {
      setReasonError(parsedReason.error.issues[0]?.message ?? "Reason is required.");
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmitPlate(parsed.data, parsedReason.data);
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
      <DialogContent className="sm:max-w-xl">
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <DialogHeader>
            <div className="flex items-center gap-2.5">
              <DialogIconBadge icon={Edit01Icon} />
              <DialogTitle>Correct Vehicle Plate</DialogTitle>
            </div>
            <DialogDescription className="text-xs">{description}</DialogDescription>
          </DialogHeader>

          {children}

          {isOnceOnly && (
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
            <RequiredFieldLabel htmlFor={inputId}>New Vehicle Number</RequiredFieldLabel>
            <Input
              id={inputId}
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

          <Field data-invalid={!!reasonError || undefined}>
            <RequiredFieldLabel htmlFor={`${inputId}-reason`}>Reason</RequiredFieldLabel>
            <Textarea
              id={`${inputId}-reason`}
              rows={3}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (reasonError) setReasonError(null);
              }}
              placeholder="e.g. Camera misread the last digit."
              disabled={isSubmitting}
              aria-invalid={!!reasonError || undefined}
              className="text-xs"
            />
            {reasonError && <FieldError errors={[{ message: reasonError }]} />}
            <FieldDescription className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
              <span>Saved to the changelog with your name.</span>
              <span className="font-mono tabular-nums">
                {reason.length}/{CHANGE_REASON_MAX_LENGTH}
              </span>
            </FieldDescription>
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
