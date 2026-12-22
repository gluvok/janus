import { NumberInput, type NumberInputProps } from "./number-input";

/** Number input for a weight in kg. */
export function WeightInput(props: NumberInputProps) {
  return (
    <NumberInput
      {...props}
      inputMode="decimal"
      step="0.01"
      min="0"
      placeholder="kg"
      className="h-8 text-xs"
    />
  );
}
