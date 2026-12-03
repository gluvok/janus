"use client";

import type { Control, FieldPath, FieldValues } from "react-hook-form";
import { Textarea } from "@/components/ui/textarea";
import { CHANGE_REASON_MAX_LENGTH } from "@/lib/validation/helpers";
import { CharacterCount } from "./character-count";
import { FormField } from "./form-field";

/** The reason a change is made (a void, a plate correction), saved to the changelog. */
export function ReasonField<T extends FieldValues, N extends FieldPath<T>>({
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
        <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
          <span>Saved to the changelog with your name.</span>
          <CharacterCount control={control} name={name} max={CHANGE_REASON_MAX_LENGTH} />
        </span>
      }
    >
      {(field) => (
        <Textarea
          {...field}
          rows={3}
          placeholder={placeholder}
          disabled={disabled}
          className="text-xs"
        />
      )}
    </FormField>
  );
}
