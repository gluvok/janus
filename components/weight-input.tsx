import type { Ref } from "react";
import { Input } from "@/components/ui/input";

interface WeightInputProps {
  id: string;
  name: string;
  /** The weight in kg, or NaN while the field is empty. */
  value: number;
  onChange: (weight: number) => void;
  onBlur: () => void;
  ref: Ref<HTMLInputElement>;
  disabled?: boolean;
  "aria-invalid": boolean;
  "aria-describedby": string | undefined;
}

/** Number input for a weight in kg. An empty field is NaN, which the schemas report as missing. */
export function WeightInput({ value, onChange, ...props }: WeightInputProps) {
  return (
    <Input
      {...props}
      type="number"
      inputMode="decimal"
      step="0.01"
      min="0"
      placeholder="kg"
      value={Number.isNaN(value) ? "" : value}
      onChange={(event) => onChange(event.target.valueAsNumber)}
      className="h-8 text-xs"
    />
  );
}
