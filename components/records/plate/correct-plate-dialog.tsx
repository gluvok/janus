"use client";

import type * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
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
  correctPlateSchema,
  plateCorrectionSchema,
} from "@/lib/validation/helpers";
import { NO_PLATE_DETECTED } from "@/lib/schemas/entries";
import type { UserRole } from "@/lib/schemas/users";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Cancel01Icon,
  CheckmarkCircle02Icon,
  Edit01Icon,
  InformationCircleIcon,
} from "@hugeicons/core-free-icons";

function createCorrectPlateFormSchema(currentPlate: string | null) {
  return plateCorrectionSchema.extend({
    vehicle_number: correctPlateSchema.refine((plate) => plate !== currentPlate, {
      error: "New vehicle number must be different from the current plate.",
    }),
  });
}

interface CorrectPlateDialogShellProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentPlate: string | null;
  description: string;
  userRole?: UserRole | null;
  onSubmitPlate: (newPlate: string, reason: string) => Promise<void>;
  children?: React.ReactNode;
}

/** Shared dialog shell for automatic entry and weighment plate corrections. */
export function CorrectPlateDialogShell({
  open,
  onOpenChange,
  ...formProps
}: CorrectPlateDialogShellProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <CorrectPlateForm onClose={() => onOpenChange(false)} {...formProps} />
      </DialogContent>
    </Dialog>
  );
}

/** Mounted with the dialog, so every opening starts from the record's current plate. */
function CorrectPlateForm({
  currentPlate,
  description,
  userRole,
  onSubmitPlate,
  onClose,
  children,
}: Omit<CorrectPlateDialogShellProps, "open" | "onOpenChange"> & { onClose: () => void }) {
  const {
    control,
    handleSubmit,
    setError,
    formState: { isSubmitting },
  } = useForm({
    resolver: zodResolver(createCorrectPlateFormSchema(currentPlate)),
    defaultValues: {
      vehicle_number: currentPlate && currentPlate !== NO_PLATE_DETECTED ? currentPlate : "",
      reason: "",
    },
  });

  const isOnceOnly = userRole === "operator" || userRole === "manager";

  const onSubmit = async (values: { vehicle_number: string; reason: string }) => {
    try {
      await onSubmitPlate(values.vehicle_number, values.reason);
      onClose();
    } catch (err: unknown) {
      toast.add({
        type: "error",
        title: "Plate correction failed",
        description: setFormServerError(setError, err, "Failed to update vehicle plate."),
      });
    }
  };

  return (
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
            As {userRole === "manager" ? "a Manager" : "an Operator"}, you can only edit this plate
            once. Further edits require an Administrator.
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
          onClick={onClose}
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
  );
}
