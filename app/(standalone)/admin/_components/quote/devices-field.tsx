import { useId, useState } from "react";
import type { UseFormReturn } from "react-hook-form";
import { NumberInput } from "@/components/forms/number-input";
import { FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { standardQuantity } from "@/lib/quote";
import type { Quote } from "@/lib/schemas/quote";

const isWholeCount = (value: number) => Number.isInteger(value) && value > 0;

/** Sets the quantities of the price-list rows; rows that were added or renamed keep theirs. */
export function DevicesField({ form }: { form: UseFormReturn<Quote> }) {
  const [devices, setDevices] = useState(1);
  const id = useId();

  const isValid = isWholeCount(devices);

  const handleChange = (value: number) => {
    setDevices(value);
    if (!isWholeCount(value)) return;
    form.getValues("items").forEach((item, index) => {
      const quantity = standardQuantity(item.description, value);
      if (quantity !== undefined) {
        form.setValue(`items.${index}.quantity`, quantity, {
          shouldDirty: true,
          shouldValidate: form.formState.isSubmitted,
        });
      }
    });
  };

  return (
    <div
      data-invalid={!isValid}
      className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs data-[invalid=true]:text-destructive"
    >
      <FieldLabel htmlFor={id} className="text-xs text-muted-foreground">
        Devices
      </FieldLabel>
      <NumberInput
        id={id}
        name="devices"
        autoComplete="off"
        inputMode="numeric"
        value={devices}
        onChange={handleChange}
        min={1}
        step={1}
        aria-invalid={!isValid}
        aria-describedby={`${id}-help`}
        className="h-8 w-16 shrink-0 text-xs tabular-nums"
      />
      {isValid ? (
        <FieldDescription id={`${id}-help`} className="text-xs">
          Sets one maintenance and three cameras per device.
        </FieldDescription>
      ) : (
        <FieldError id={`${id}-help`} className="text-xs">
          Enter a whole number of 1 or more. The quantities below are unchanged.
        </FieldError>
      )}
    </div>
  );
}
