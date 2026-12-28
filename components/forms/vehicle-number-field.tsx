"use client";

import type { Control, FieldPathByValue, FieldValues } from "react-hook-form";
import { Input } from "@/components/ui/input";
import { FormField } from "./form-field";

export function VehicleNumberField<T extends FieldValues>({
  control,
  name,
  className,
}: {
  control: Control<T>;
  name: FieldPathByValue<T, string>;
  className?: string;
}) {
  return (
    <FormField control={control} name={name} label="Vehicle Number" className={className}>
      {(field) => (
        <Input
          {...field}
          placeholder="e.g. MH12AB1234…"
          autoComplete="off"
          spellCheck={false}
          autoCapitalize="characters"
          className="h-8 font-mono text-xs uppercase placeholder:normal-case"
        />
      )}
    </FormField>
  );
}
