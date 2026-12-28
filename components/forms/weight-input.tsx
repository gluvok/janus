import { cn } from "@/lib/utils";
import { NumberInput, type NumberInputProps } from "./number-input";

/** Number input for a weight in kg. */
export function WeightInput({ className, ...props }: NumberInputProps) {
  return (
    <NumberInput
      inputMode="decimal"
      step="0.01"
      min="0"
      placeholder="e.g. 1250…"
      className={cn("h-8 text-xs tabular-nums", className)}
      {...props}
    />
  );
}
