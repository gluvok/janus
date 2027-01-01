import { useId, useState } from "react";
import {
  useFormState,
  type Control,
  type UseFormGetValues,
  type UseFormSetValue,
} from "react-hook-form";
import { NumberInput } from "@/components/forms/number-input";
import { FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { standardQuantity } from "@/lib/quote";
import type { Quote } from "@/lib/schemas/quote";
import { cn } from "@/lib/utils";

const isWholeCount = (value: number) => Number.isInteger(value) && value > 0;

/** Sets the quantities of the price-list rows; rows that were added or renamed keep theirs. */
export function DevicesField({
  control,
  getValues,
  setValue,
}: {
  control: Control<Quote>;
  getValues: UseFormGetValues<Quote>;
  setValue: UseFormSetValue<Quote>;
}) {
  const [devices, setDevices] = useState(1);
  const { isSubmitted } = useFormState({ control, name: "items" });
  const id = useId();

  const isValid = isWholeCount(devices);

  const handleChange = (value: number) => {
    setDevices(value);
    if (!isWholeCount(value)) return;
    getValues("items").forEach((item, index) => {
      const quantity = standardQuantity(item.description, value);
      if (quantity !== undefined) {
        setValue(`items.${index}.quantity`, quantity, {
          shouldDirty: true,
          shouldValidate: isSubmitted,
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
        aria-describedby={`${id}-${isValid ? "help" : "error"}`}
        className="h-8 w-16 shrink-0 text-xs tabular-nums"
      />
      {/* The help keeps its space under the error, so clearing the box moves nothing. */}
      <div className="grid *:col-start-1 *:row-start-1">
        {isValid ? null : (
          <FieldError id={`${id}-error`} className="text-xs">
            Enter a whole number of 1 or more.
          </FieldError>
        )}
        <FieldDescription id={`${id}-help`} className={cn("text-xs", !isValid && "invisible")}>
          Sets 1 maintenance and 3 cameras per device.
        </FieldDescription>
      </div>
    </div>
  );
}
