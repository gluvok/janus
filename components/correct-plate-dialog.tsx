"use client";

import type * as React from "react";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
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
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import {
  CharacterCount,
  DialogIconBadge,
  FormField,
  FormRequiredNotice,
  FormRootError,
  setFormServerError,
} from "@/components/form-primitives";
import {
  CHANGE_REASON_MAX_LENGTH,
  changeReasonSchema,
  correctPlateSchema,
} from "@/lib/validation/helpers";
import { NO_PLATE_DETECTED } from "@/app/entries/types";
import type { UserRole } from "@/app/users/types";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Cancel01Icon,
  CheckmarkCircle02Icon,
  Edit01Icon,
  InformationCircleIcon,
} from "@hugeicons/core-free-icons";

function createCorrectPlateFormSchema(currentPlate: string | null) {
  return z.strictObject({
    vehicle_number: correctPlateSchema.refine((plate) => plate !== currentPlate, {
      error: "New vehicle number must be different from the current plate.",
    }),
    reason: changeReasonSchema,
  });
}

type CorrectPlateForm = z.infer<ReturnType<typeof createCorrectPlateFormSchema>>;

export interface CorrectPlateDialogShellProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  recordKey: number | null;
  currentPlate: string | null;
  description: string;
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
  userRole,
  onSubmitPlate,
  children,
}: CorrectPlateDialogShellProps) {
  const initialPlate = currentPlate && currentPlate !== NO_PLATE_DETECTED ? currentPlate : "";

  const {
    control,
    handleSubmit,
    reset,
    setError,
    formState: { isSubmitting },
  } = useForm<CorrectPlateForm>({
    resolver: zodResolver(createCorrectPlateFormSchema(currentPlate)),
    mode: "onSubmit",
    reValidateMode: "onChange",
    defaultValues: { vehicle_number: initialPlate, reason: "" },
  });

  useEffect(() => {
    if (open && recordKey !== null && currentPlate !== null) {
      reset({ vehicle_number: initialPlate, reason: "" });
    }
  }, [open, recordKey, currentPlate, initialPlate, reset]);

  const isOnceOnly = userRole === "operator" || userRole === "manager";

  const onSubmit = async (values: CorrectPlateForm) => {
    try {
      await onSubmitPlate(values.vehicle_number, values.reason);
      onOpenChange(false);
    } catch (err: unknown) {
      toast.add({
        type: "error",
        title: "Plate correction failed",
        description: setFormServerError(setError, err, "Failed to update vehicle plate."),
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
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
          <FormField control={control} name="vehicle_number" label="New Vehicle Number">
            {(field) => (
              <Input
                {...field}
                placeholder="e.g. MH12AB1234"
                disabled={isSubmitting}
                className="font-mono uppercase"
                autoComplete="off"
              />
            )}
          </FormField>

          <FormField
            control={control}
            name="reason"
            label="Reason"
            description={
              <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
                <span>Saved to the changelog with your name.</span>
                <CharacterCount control={control} name="reason" max={CHANGE_REASON_MAX_LENGTH} />
              </span>
            }
          >
            {(field) => (
              <Textarea
                {...field}
                rows={3}
                placeholder="e.g. Camera misread the last digit."
                disabled={isSubmitting}
                className="text-xs"
              />
            )}
          </FormField>

          <FormRootError control={control} />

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
