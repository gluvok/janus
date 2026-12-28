import { flushSync } from "react-dom";
import { useRef } from "react";
import { useFieldArray, useWatch, type Control } from "react-hook-form";
import { HugeiconsIcon } from "@hugeicons/react";
import { Delete02Icon, PlusSignIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { formatPaise, itemAmount } from "@/lib/quote";
import { MAX_QUOTE_ITEMS, type Quote, type QuoteItem } from "@/lib/schemas/quote";
import { cn } from "@/lib/utils";
import { NumberField, TextField } from "../shared/form-fields";

/** NaN shows as an empty price, so a forgotten one is an error instead of ₹0. */
const EMPTY_ITEM: QuoteItem = { description: "", quantity: 1, unit_price: Number.NaN };

const COLUMNS = "@xl:grid-cols-[minmax(0,1fr)_4rem_6.5rem_6.5rem_2rem]";
/** Once the list is wide enough, the column headings name the fields, and the labels stay for screen readers. */
const HIDE_LABEL = "@xl:[&>label]:sr-only";

function ItemAmount({ control, index }: { control: Control<Quote>; index: number }) {
  const [quantity, unitPrice] = useWatch({
    control,
    name: [`items.${index}.quantity`, `items.${index}.unit_price`],
  });
  return (
    <span className="self-center text-xs font-medium tabular-nums @xl:flex @xl:h-8 @xl:items-center @xl:justify-end @xl:self-start">
      <span className="font-normal text-muted-foreground @xl:sr-only">Amount </span>
      {formatPaise(itemAmount({ quantity: quantity || 0, unit_price: unitPrice || 0 }))}
    </span>
  );
}

export function QuoteItemsFields({ control }: { control: Control<Quote> }) {
  const { fields, append, remove } = useFieldArray({ control, name: "items" });
  const addButtonRef = useRef<HTMLButtonElement>(null);

  return (
    <div className="@container flex flex-col">
      <div
        aria-hidden
        className={cn(
          "hidden gap-1.5 border-b border-border pb-1.5 text-xs text-muted-foreground @xl:grid",
          COLUMNS,
        )}
      >
        <span>Description</span>
        <span>Qty</span>
        <span>Unit Price (₹)</span>
        <span className="text-right">Amount</span>
      </div>
      <ul className="flex flex-col divide-y divide-border @xl:divide-y-0 @xl:pt-1.5">
        {fields.map((item, index) => (
          <li key={item.id}>
            <div
              role="group"
              aria-label={`Item ${index + 1}`}
              className={cn(
                "grid grid-cols-2 gap-x-2.5 gap-y-2 py-2 @xl:gap-1.5 @xl:py-1",
                COLUMNS,
              )}
            >
              <TextField
                control={control}
                name={`items.${index}.description`}
                label={`Item ${index + 1}`}
                placeholder="e.g. Weighbridge automation…"
                className={cn("col-span-2 @xl:col-span-1", HIDE_LABEL)}
              />
              <NumberField
                control={control}
                name={`items.${index}.quantity`}
                label="Qty"
                inputMode="decimal"
                step="any"
                className={HIDE_LABEL}
              />
              <NumberField
                control={control}
                name={`items.${index}.unit_price`}
                label="Unit Price (₹)"
                inputMode="decimal"
                step="any"
                className={HIDE_LABEL}
              />
              <ItemAmount control={control} index={index} />
              {fields.length > 1 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-lg"
                  onClick={() => {
                    // The focused button goes with its row. Removed first, since a full list
                    // keeps “Add Item” disabled.
                    flushSync(() => remove(index));
                    addButtonRef.current?.focus();
                  }}
                  aria-label={`Remove item ${index + 1}`}
                  className="size-8 justify-self-end text-muted-foreground hover:text-destructive cursor-pointer"
                >
                  <HugeiconsIcon icon={Delete02Icon} className="size-3.5" aria-hidden="true" />
                </Button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
      <Button
        ref={addButtonRef}
        type="button"
        variant="outline"
        size="lg"
        onClick={() => append(EMPTY_ITEM)}
        disabled={fields.length >= MAX_QUOTE_ITEMS}
        className="mt-2 h-8 self-start px-2.5 text-xs cursor-pointer"
      >
        <HugeiconsIcon icon={PlusSignIcon} data-icon="inline-start" aria-hidden="true" />
        Add Item
      </Button>
    </div>
  );
}
