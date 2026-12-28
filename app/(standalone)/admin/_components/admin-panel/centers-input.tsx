import { NumberInput, type NumberInputProps } from "@/components/forms/number-input";
import { MAX_CENTERS_PER_FACTORY } from "@/lib/schemas/onboarding";

/** How many centers to create, for a new factory or an existing one. */
export function CentersInput(props: NumberInputProps) {
  return (
    <NumberInput
      {...props}
      min={1}
      max={MAX_CENTERS_PER_FACTORY}
      step={1}
      inputMode="numeric"
      className="h-8 text-xs tabular-nums"
    />
  );
}
