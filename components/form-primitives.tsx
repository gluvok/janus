"use client";

import * as React from "react";
import {
  useController,
  useFormState,
  useWatch,
  type Control,
  type ControllerRenderProps,
  type FieldPath,
  type FieldValues,
  type UseFormSetError,
} from "react-hook-form";
import { DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { FormDirtyIndicator } from "@/components/forms/form-dirty-indicator";
import { RequiredFieldLabel } from "@/components/forms/required-field-label";
import { getErrorMessage } from "@/lib/utils";
import { HugeiconsIcon } from "@hugeicons/react";
import { AlertCircleIcon, Cancel01Icon, FloppyDiskIcon } from "@hugeicons/core-free-icons";

type IconProp = React.ComponentProps<typeof HugeiconsIcon>["icon"];

export function FormRequiredNotice() {
  return (
    <p className="text-2xs text-muted-foreground">
      <span className="text-destructive font-semibold">*</span> indicates required field
    </p>
  );
}

export function FormErrorBanner({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <div className="flex items-center gap-2 rounded-md bg-destructive/10 p-2.5 text-xs text-destructive">
      <HugeiconsIcon icon={AlertCircleIcon} className="size-4 shrink-0" data-icon="inline-start" />
      <span>{error}</span>
    </div>
  );
}

/**
 * Stores a failed request's message as the form's own error. react-hook-form clears it on
 * the next submit, so forms don't keep a separate piece of state for it.
 */
export function setFormServerError<T extends FieldValues>(
  setError: UseFormSetError<T>,
  err: unknown,
  fallback: string,
): string {
  const message = getErrorMessage(err, fallback);
  setError("root.serverError", { type: "server", message });
  return message;
}

/** Banner for the error set by `setFormServerError`. Omit `control` inside a FormProvider. */
export function FormRootError<T extends FieldValues>({ control }: { control?: Control<T> }) {
  const { errors } = useFormState({ control });
  return <FormErrorBanner error={errors.root?.serverError?.message ?? null} />;
}

/** Props to spread onto the control a `FormField` wraps. */
type FormFieldControlProps<T extends FieldValues, N extends FieldPath<T>> = ControllerRenderProps<
  T,
  N
> & {
  id: string;
  "aria-invalid": boolean;
  "aria-describedby": string | undefined;
};

interface FormFieldProps<T extends FieldValues, N extends FieldPath<T>> {
  /** Omit inside a FormProvider. */
  control?: Control<T>;
  name: N;
  label: React.ReactNode;
  icon?: IconProp;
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

  return (
    <Field data-invalid={fieldState.invalid} className={className}>
      <RequiredFieldLabel htmlFor={id} icon={icon} required={required}>
        {label}
      </RequiredFieldLabel>
      {children({
        ...field,
        id,
        "aria-invalid": fieldState.invalid,
        "aria-describedby": fieldState.error ? errorId : undefined,
      })}
      {fieldState.error && <FieldError id={errorId} errors={[fieldState.error]} />}
      {description && <FieldDescription>{description}</FieldDescription>}
    </Field>
  );
}

/** "12/500" counter for a text field, counting characters as the schemas do. Subscribes on its own so typing re-renders only this. */
export function CharacterCount<T extends FieldValues>({
  control,
  name,
  max,
}: {
  control?: Control<T>;
  name: FieldPath<T>;
  max: number;
}) {
  const value: unknown = useWatch({ control, name });
  return (
    <span className="font-mono tabular-nums">
      {typeof value === "string" ? Array.from(value).length : 0}/{max}
    </span>
  );
}

export function DialogIconBadge({
  icon,
  variant = "primary",
}: {
  icon: IconProp;
  variant?: "primary" | "destructive";
}) {
  return (
    <div
      className={
        variant === "destructive"
          ? "flex size-8 shrink-0 items-center justify-center rounded-lg border border-destructive/20 bg-destructive/10 text-destructive"
          : "flex size-7 shrink-0 items-center justify-center rounded-md border border-primary/20 bg-primary/10 text-primary"
      }
    >
      <HugeiconsIcon icon={icon} className="size-4" />
    </div>
  );
}

interface DialogActionFooterProps<T extends FieldValues> {
  /** Omit inside a FormProvider. */
  control?: Control<T>;
  onCancel: () => void;
  submitLabel: string;
  /** Holds save back while the form's values are still being prepared. */
  submitDisabled?: boolean;
}

/** Cancel and save buttons for a dialog form; save stays off until something has changed. */
export function DialogActionFooter<T extends FieldValues>({
  control,
  onCancel,
  submitLabel,
  submitDisabled = false,
}: DialogActionFooterProps<T>) {
  const { isDirty, isSubmitting } = useFormState({ control });

  return (
    <DialogFooter className="flex flex-row items-center justify-between sm:justify-between w-full gap-2 pt-3.5 border-t border-border/40">
      <FormDirtyIndicator isDirty={isDirty} className="mr-auto" />
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onCancel}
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
        <Button
          type="submit"
          size="sm"
          disabled={isSubmitting || !isDirty || submitDisabled}
          className="h-8 gap-1.5 text-xs"
        >
          {isSubmitting ? (
            <Spinner className="size-3.5" data-icon="inline-start" />
          ) : (
            <HugeiconsIcon
              icon={FloppyDiskIcon}
              className="size-3.5 text-primary-foreground"
              data-icon="inline-start"
            />
          )}
          <span>{submitLabel}</span>
        </Button>
      </div>
    </DialogFooter>
  );
}
