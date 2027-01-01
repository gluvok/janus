"use client";

import type * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { FormField, FormNotice, ReasonField, reportFormServerError } from "@/components/forms";
import { Callout } from "@/components/dialogs/callout";
import { DialogSubmitFooter } from "@/components/dialogs/dialog-submit-footer";
import { FormDialogRoot, useReportDirty } from "@/components/dialogs/form-dialog-root";
import { IconDialogHeader } from "@/components/dialogs/icon-dialog-title";
import { isConflict } from "@/lib/http";
import type { AllowedPlateEditPolicy } from "@/lib/rbac";
import { ROLE_META } from "@/lib/roles";
import { correctPlateSchema, plateCorrectionSchema } from "@/lib/validation/helpers";
import { NO_PLATE_DETECTED } from "@/lib/schemas/entries";
import { useUserStore } from "@/stores/use-user-store";
import { CheckmarkCircle02Icon, Edit01Icon } from "@hugeicons/core-free-icons";

function createCorrectPlateFormSchema(currentPlate: string) {
  return plateCorrectionSchema.extend({
    vehicle_number: correctPlateSchema.refine((plate) => plate !== currentPlate, {
      error: "Enter a vehicle number different from the current plate.",
    }),
  });
}

interface CorrectPlateDialogShellProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentPlate: string;
  description: string;
  /** From the plate-edit evaluation that let the dialog open. */
  policy: AllowedPlateEditPolicy;
  onSubmitPlate: (newPlate: string, reason: string) => Promise<void>;
  /** The record has changed since it was listed: the table should fetch again. */
  onConflict: () => void;
  children?: React.ReactNode;
}

/** Shared dialog shell for automatic entry and weighment plate corrections. */
export function CorrectPlateDialogShell({
  open,
  onOpenChange,
  ...formProps
}: CorrectPlateDialogShellProps) {
  return (
    <FormDialogRoot open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <CorrectPlateForm onClose={() => onOpenChange(false)} {...formProps} />
      </DialogContent>
    </FormDialogRoot>
  );
}

/** Mounted with the dialog, so every opening starts from the record’s current plate. */
function CorrectPlateForm({
  currentPlate,
  description,
  policy,
  onSubmitPlate,
  onConflict,
  onClose,
  children,
}: Omit<CorrectPlateDialogShellProps, "open" | "onOpenChange"> & { onClose: () => void }) {
  const {
    control,
    handleSubmit,
    setError,
    formState: { isSubmitting, isDirty },
  } = useForm({
    resolver: zodResolver(createCorrectPlateFormSchema(currentPlate)),
    defaultValues: {
      vehicle_number: currentPlate === NO_PLATE_DETECTED ? "" : currentPlate,
      reason: "",
    },
  });

  useReportDirty(isDirty);

  const role = useUserStore((s) => s.user?.role);
  const onceOnlyRole = policy === "once" && role ? ROLE_META[role].label : null;

  const onSubmit = async (values: { vehicle_number: string; reason: string }) => {
    try {
      await onSubmitPlate(values.vehicle_number, values.reason);
      onClose();
    } catch (err: unknown) {
      reportFormServerError(setError, err, {
        title: "Plate Correction Failed",
        fallback: "Couldn’t update the vehicle plate. Try again in a moment.",
      });
      if (isConflict(err)) onConflict();
    }
  };

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <IconDialogHeader icon={Edit01Icon} title="Correct Vehicle Plate" description={description} />

      {children}

      {onceOnlyRole ? (
        <Callout>
          As {/^[AEIOU]/.test(onceOnlyRole) ? "an" : "a"} {onceOnlyRole}, you can only edit this
          plate once. Further edits require an Administrator.
        </Callout>
      ) : null}

      <FormNotice control={control} />
      <FormField control={control} name="vehicle_number" label="New Vehicle Number">
        {(field) => (
          <Input
            {...field}
            placeholder="e.g. MH12AB1234…"
            readOnly={isSubmitting}
            className="font-mono uppercase placeholder:normal-case"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
          />
        )}
      </FormField>

      <ReasonField
        control={control}
        name="reason"
        placeholder="e.g. Camera misread the last digit…"
        disabled={isSubmitting}
      />

      <DialogSubmitFooter
        onCancel={onClose}
        isSubmitting={isSubmitting}
        submitLabel="Update Plate"
        submitIcon={CheckmarkCircle02Icon}
      />
    </form>
  );
}
