"use client";

import type * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { FormField, FormNotice, reportFormServerError } from "@/components/forms";
import { Callout } from "@/components/dialogs/callout";
import { FormDialogRoot, useReportDirty } from "@/components/dialogs/form-dialog-root";
import { IconDialogHeader } from "@/components/dialogs/icon-dialog-title";
import { ReasonSubmitSection } from "@/components/records/reason-submit-section";
import type { AllowedPlateEditPolicy } from "@/lib/rbac";
import { ROLE_META } from "@/lib/roles";
import { correctPlateSchema, plateCorrectionSchema } from "@/lib/validation/helpers";
import { NO_PLATE_DETECTED } from "@/lib/schemas/entries";
import type { UserRole } from "@/lib/schemas/users";
import {
  CheckmarkCircle02Icon,
  Edit01Icon,
  InformationCircleIcon,
} from "@hugeicons/core-free-icons";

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
  /** Names the role in the “once only” notice. */
  userRole: UserRole;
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
  userRole,
  onSubmitPlate,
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

  const onceOnlyRole = policy === "once" ? ROLE_META[userRole].label : null;

  const onSubmit = async (values: { vehicle_number: string; reason: string }) => {
    try {
      await onSubmitPlate(values.vehicle_number, values.reason);
      onClose();
    } catch (err: unknown) {
      reportFormServerError(setError, err, {
        title: "Plate Correction Failed",
        fallback: "Couldn’t update the vehicle plate. Try again in a moment.",
      });
    }
  };

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <IconDialogHeader icon={Edit01Icon} title="Correct Vehicle Plate" description={description} />

      {children}

      {onceOnlyRole ? (
        <Callout
          icon={InformationCircleIcon}
          iconClassName="text-primary"
          className="text-xs/relaxed"
        >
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

      <ReasonSubmitSection
        control={control}
        name="reason"
        placeholder="e.g. Camera misread the last digit…"
        isSubmitting={isSubmitting}
        onCancel={onClose}
        submitLabel="Update Plate"
        busyLabel="Updating Plate…"
        submitIcon={CheckmarkCircle02Icon}
      />
    </form>
  );
}
