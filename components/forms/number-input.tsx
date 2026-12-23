import type * as React from "react";
import { Input } from "@/components/ui/input";

export type NumberInputProps = Omit<
  React.ComponentProps<typeof Input>,
  "type" | "value" | "onChange"
> & {
  /** NaN while the field is empty, which the schemas report as missing. */
  value: number;
  onChange: (value: number) => void;
};

export function NumberInput({ value, onChange, ...props }: NumberInputProps) {
  return (
    <Input
      {...props}
      type="number"
      // Scrolling the page over a focused number field would change its value.
      onWheel={(event) => event.currentTarget.blur()}
      value={Number.isNaN(value) ? "" : value}
      onChange={(event) => onChange(event.target.valueAsNumber)}
    />
  );
}
