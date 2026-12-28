"use client";

import type { Control, FieldPathByValue, FieldValues } from "react-hook-form";
import { Textarea } from "@/components/ui/textarea";
import { CHANGE_REASON_MAX_LENGTH } from "@/lib/validation/helpers";
import { DescriptionWithCount } from "./character-count";
import { FormField } from "./form-field";

/** The reason a change is made (a void, a plate correction), recorded in Changes. */
export function ReasonField<T extends FieldValues, N extends FieldPathByValue<T, string>>({
  control,
  name,
  placeholder,
  disabled,
}: {
  control: Control<T>;
  name: N;
  placeholder: string;
  disabled: boolean;
}) {
  return (
    <FormField
      control={control}
      name={name}
      label="Reason"
      description={
        <DescriptionWithCount
          hint="Recorded in Changes with your name."
          control={control}
          name={name}
          max={CHANGE_REASON_MAX_LENGTH}
        />
      }
    >
      {(field) => (
        <Textarea
          {...field}
          rows={3}
          placeholder={placeholder}
          // Not disabled: keeps focus in place if submission fails.
          readOnly={disabled}
          className="text-xs"
        />
      )}
    </FormField>
  );
}
