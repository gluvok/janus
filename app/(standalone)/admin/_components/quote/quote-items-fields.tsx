import { useFieldArray, type Control } from "react-hook-form";
import { HugeiconsIcon } from "@hugeicons/react";
import { Delete02Icon, PlusSignIcon } from "@hugeicons/core-free-icons";
import { FormField } from "@/components/forms";
import { NumberInput } from "@/components/forms/number-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MAX_QUOTE_ITEMS, type Quote, type QuoteItem } from "@/lib/schemas/quote";

/** NaN shows as an empty price, so a forgotten one is an error instead of ₹0. */
export const EMPTY_ITEM: QuoteItem = { description: "", quantity: 1, unit_price: Number.NaN };

export function QuoteItemsFields({ control }: { control: Control<Quote> }) {
  const { fields, append, remove } = useFieldArray({ control, name: "items" });

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-3">
        {fields.map((item, index) => (
          <li
            key={item.id}
            className="grid grid-cols-2 gap-3 rounded-md border border-border p-3 sm:grid-cols-[1fr_5rem_8rem]"
          >
            <FormField
              control={control}
              name={`items.${index}.description`}
              label={`Item ${index + 1}`}
              className="col-span-2 sm:col-span-1"
            >
              {(field) => (
                <Input
                  {...field}
                  placeholder="e.g. Weighbridge automation"
                  autoComplete="off"
                  className="h-8 text-xs"
                />
              )}
            </FormField>
            <FormField control={control} name={`items.${index}.quantity`} label="Qty">
              {(field) => (
                <NumberInput {...field} inputMode="decimal" step="any" className="h-8 text-xs" />
              )}
            </FormField>
            <FormField control={control} name={`items.${index}.unit_price`} label="Unit price">
              {(field) => (
                <NumberInput
                  {...field}
                  inputMode="decimal"
                  step="any"
                  placeholder="₹"
                  className="h-8 text-xs"
                />
              )}
            </FormField>
            {fields.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => remove(index)}
                aria-label={`Remove item ${index + 1}`}
                className="col-span-full justify-self-end text-muted-foreground"
              >
                <HugeiconsIcon icon={Delete02Icon} data-icon="inline-start" />
                Remove
              </Button>
            )}
          </li>
        ))}
      </ul>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => append(EMPTY_ITEM)}
        disabled={fields.length >= MAX_QUOTE_ITEMS}
        className="self-start"
      >
        <HugeiconsIcon icon={PlusSignIcon} data-icon="inline-start" />
        Add item
      </Button>
    </div>
  );
}
