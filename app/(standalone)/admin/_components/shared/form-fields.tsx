import * as React from "react";
import {
  useController,
  type Control,
  type FieldPathByValue,
  type FieldValues,
} from "react-hook-form";
import { FormField } from "@/components/forms";
import { NumberInput, type NumberInputProps } from "@/components/forms/number-input";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface FieldProps<T extends FieldValues, V> {
  control?: Control<T>;
  name: FieldPathByValue<T, V>;
  label: string;
  required?: boolean;
  description?: string;
  className?: string;
}

const INPUT_MODE_BY_TYPE: Partial<
  Record<"email" | "tel" | "date" | "url", React.HTMLAttributes<HTMLInputElement>["inputMode"]>
> = {
  email: "email",
  tel: "tel",
  url: "url",
};

export function TextField<T extends FieldValues>({
  type,
  placeholder,
  spellCheck,
  autoCapitalize,
  autoCorrect,
  className,
  ...props
}: FieldProps<T, string> & {
  type?: "email" | "tel" | "date" | "url";
  placeholder?: string;
  spellCheck?: boolean;
  autoCapitalize?: string;
  autoCorrect?: string;
}) {
  return (
    <FormField {...props} className={cn("gap-1.5", className)}>
      {(field) => (
        <Input
          {...field}
          type={type}
          inputMode={type ? INPUT_MODE_BY_TYPE[type] : undefined}
          placeholder={placeholder}
          autoComplete="off"
          spellCheck={spellCheck ?? (type === "email" || type === "url" ? false : undefined)}
          autoCapitalize={
            autoCapitalize ?? (type === "email" || type === "url" ? "none" : undefined)
          }
          autoCorrect={autoCorrect ?? (type === "email" || type === "url" ? "off" : undefined)}
          className="h-8 text-xs"
        />
      )}
    </FormField>
  );
}

export function MultilineField<T extends FieldValues>({
  rows,
  placeholder,
  className,
  ...props
}: FieldProps<T, string> & { rows: number; placeholder?: string }) {
  return (
    <FormField {...props} className={cn("gap-1.5", className)}>
      {(field) => (
        <Textarea
          {...field}
          rows={rows}
          placeholder={placeholder}
          autoComplete="off"
          className="min-h-12 py-1.5 text-xs"
        />
      )}
    </FormField>
  );
}

export function NumberField<T extends FieldValues>({
  step = 1,
  inputMode,
  placeholder,
  className,
  ...props
}: FieldProps<T, number> & Pick<NumberInputProps, "step" | "inputMode" | "placeholder">) {
  return (
    <FormField {...props} className={cn("gap-1.5", className)}>
      {(field) => (
        <NumberInput
          {...field}
          step={step}
          inputMode={inputMode ?? (step === 1 ? "numeric" : "decimal")}
          autoComplete="off"
          placeholder={placeholder}
          className="h-8 text-xs tabular-nums"
        />
      )}
    </FormField>
  );
}

/** A checkbox with its label beside it; a yes or no has nothing to get wrong, so no error. */
export function CheckboxField<T extends FieldValues>({
  control,
  name,
  label,
}: Pick<FieldProps<T, boolean>, "control" | "name" | "label">) {
  const { field } = useController({ control, name });
  const { value, onChange, ...props } = field;
  const id = React.useId();
  return (
    <Field orientation="horizontal">
      <Checkbox {...props} id={id} checked={value} onCheckedChange={onChange} />
      <FieldLabel htmlFor={id} className="text-xs leading-snug font-normal">
        {label}
      </FieldLabel>
    </Field>
  );
}
