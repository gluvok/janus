"use client";

import type { Control, FieldPathByValue, FieldValues } from "react-hook-form";
import { FormRootError, ReasonField } from "@/components/forms";
import { DialogSubmitFooter } from "@/components/dialogs/dialog-submit-footer";
import type { AppIcon } from "@/lib/icons";

/** The tail of a record change form: the reason, the server error and the submit buttons. */
export function ReasonSubmitSection<T extends FieldValues, N extends FieldPathByValue<T, string>>({
  control,
  name,
  placeholder,
  isSubmitting,
  onCancel,
  submitLabel,
  busyLabel,
  submitIcon,
  variant,
  footerClassName,
}: {
  control: Control<T>;
  name: N;
  placeholder: string;
  isSubmitting: boolean;
  onCancel: () => void;
  submitLabel: string;
  busyLabel?: string;
  submitIcon: AppIcon;
  variant?: "default" | "destructive";
  footerClassName?: string;
}) {
  return (
    <>
      <ReasonField
        control={control}
        name={name}
        placeholder={placeholder}
        disabled={isSubmitting}
      />

      <FormRootError control={control} />

      <DialogSubmitFooter
        onCancel={onCancel}
        isSubmitting={isSubmitting}
        submitLabel={submitLabel}
        busyLabel={busyLabel}
        submitIcon={submitIcon}
        variant={variant}
        className={footerClassName}
      />
    </>
  );
}
