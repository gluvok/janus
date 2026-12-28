"use client";

import * as React from "react";
import {
  useController,
  type Control,
  type ControllerRenderProps,
  type FieldPath,
  type FieldValues,
} from "react-hook-form";
import { Field, FieldDescription, FieldError } from "@/components/ui/field";
import type { AppIcon } from "@/lib/icons";
import { RequiredFieldLabel } from "./required-field-label";

/** Props to spread onto the control a `FormField` wraps. */
type FormFieldControlProps<T extends FieldValues, N extends FieldPath<T>> = ControllerRenderProps<
  T,
  N
> & {
  id: string;
  "aria-invalid": boolean;
  "aria-required": boolean | undefined;
  "aria-describedby": string | undefined;
};

interface FormFieldProps<T extends FieldValues, N extends FieldPath<T>> {
  /** Omit inside a FormProvider. */
  control?: Control<T>;
  name: N;
  label: React.ReactNode;
  icon?: AppIcon;
  required?: boolean;
  description?: React.ReactNode;
  className?: string;
  children: (field: FormFieldControlProps<T, N>) => React.ReactNode;
}

/**
 * One labelled form field wired to react-hook-form: label, control, error and description.
 * The control receives the field's ref, so a failed submit focuses the first invalid one.
 */
export function FormField<T extends FieldValues, N extends FieldPath<T>>({
  control,
  name,
  label,
  icon,
  required = true,
  description,
  className,
  children,
}: FormFieldProps<T, N>) {
  const { field, fieldState } = useController({ control, name });
  const id = React.useId();
  const errorId = `${id}-error`;
  const descriptionId = `${id}-description`;

  return (
    <Field data-invalid={fieldState.invalid} className={className}>
      <RequiredFieldLabel htmlFor={id} icon={icon} required={required}>
        {label}
      </RequiredFieldLabel>
      {children({
        ...field,
        id,
        "aria-invalid": fieldState.invalid,
        "aria-required": required || undefined,
        "aria-describedby":
          [fieldState.error && errorId, description && descriptionId].filter(Boolean).join(" ") ||
          undefined,
      })}
      {fieldState.error ? <FieldError id={errorId} errors={[fieldState.error]} /> : null}
      {description ? <FieldDescription id={descriptionId}>{description}</FieldDescription> : null}
    </Field>
  );
}
