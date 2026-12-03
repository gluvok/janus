"use client";

import type * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Dialog, DialogContent, DialogDescription, DialogHeader } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import {
  FormField,
  FormRequiredNotice,
  FormRootError,
  ReasonField,
  setFormServerError,
} from "@/components/forms";
import { Callout } from "@/components/dialogs/callout";
import { DialogSubmitFooter } from "@/components/dialogs/dialog-submit-footer";
import { IconDialogTitle } from "@/components/dialogs/icon-dialog-title";
import { correctPlateSchema, plateCorrectionSchema } from "@/lib/validation/helpers";
import { NO_PLATE_DETECTED } from "@/lib/schemas/entries";
import type { UserRole } from "@/lib/schemas/users";
import {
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
        <IconDialogTitle icon={Edit01Icon}>Correct Vehicle Plate</IconDialogTitle>
        <DialogDescription className="text-xs">{description}</DialogDescription>
      </DialogHeader>

      {children}

      {isOnceOnly && (
        <Callout
          icon={InformationCircleIcon}
          iconClassName="text-primary"
          className="text-2xs/relaxed"
        >
          As {userRole === "manager" ? "a Manager" : "an Operator"}, you can only edit this plate
          once. Further edits require an Administrator.
        </Callout>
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

      <ReasonField
        control={control}
        name="reason"
        placeholder="e.g. Camera misread the last digit."
        disabled={isSubmitting}
      />

      <FormRootError control={control} />

      <DialogSubmitFooter
        onCancel={onClose}
        isSubmitting={isSubmitting}
        submitLabel="Update Plate"
        submitIcon={CheckmarkCircle02Icon}
      />
    </form>
  );
}
