"use client";

import { useForm, useWatch, type Control } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Download01Icon } from "@hugeicons/core-free-icons";
import { FormField, FormRequiredNotice, SubmitButton } from "@/components/forms";
import { NumberInput } from "@/components/forms/number-input";
import { FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { formatPaise, quoteTotals } from "@/lib/quote";
import { quoteSchema, type Quote } from "@/lib/schemas/quote";
import { getErrorMessage } from "@/lib/utils";
import { EMPTY_ITEM, QuoteItemsFields } from "./quote-items-fields";

/** The total as it is typed; an empty number counts as 0 until it is filled in. */
function QuoteTotal({ control }: { control: Control<Quote> }) {
  const [items, gstRate] = useWatch({ control, name: ["items", "gst_rate"] });
  const { subtotal, gst, total } = quoteTotals({
    items: items.map((item) => ({
      ...item,
      quantity: item.quantity || 0,
      unit_price: item.unit_price || 0,
    })),
    gst_rate: gstRate || 0,
  });
  return (
    <div className="flex items-baseline justify-between gap-4 rounded-md border border-border bg-muted/30 p-3 text-xs tabular-nums">
      <span className="text-muted-foreground">
        {formatPaise(subtotal)} + {formatPaise(gst)} GST
      </span>
      <span className="text-sm font-semibold">{formatPaise(total)}</span>
    </div>
  );
}

export function QuoteStep() {
  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<Quote>({
    resolver: zodResolver(quoteSchema),
    defaultValues: {
      customer_name: "",
      customer_details: "",
      items: [EMPTY_ITEM],
      gst_rate: 18,
      valid_days: 30,
      notes: "",
    },
  });

  const onSubmit = async (quote: Quote) => {
    try {
      // The PDF code is heavy, so it loads with the first quote and not with the panel.
      const { downloadQuote } = await import("./download-quote");
      await downloadQuote(quote);
    } catch (err: unknown) {
      toast.add({
        type: "error",
        title: "Download Failed",
        description: getErrorMessage(err, "Failed to prepare the quote."),
      });
    }
  };

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <FormRequiredNotice />
      <FormField control={control} name="customer_name" label="Customer">
        {(field) => (
          <Input
            {...field}
            placeholder="e.g. Acme Sugar"
            autoComplete="off"
            className="h-8 text-xs"
          />
        )}
      </FormField>
      <FormField
        control={control}
        name="customer_details"
        label="Customer details"
        required={false}
      >
        {(field) => (
          <Textarea
            {...field}
            rows={2}
            placeholder="Address, contact person, GSTIN"
            className="text-xs"
          />
        )}
      </FormField>

      <QuoteItemsFields control={control} />

      <FieldGroup className="grid grid-cols-2 gap-3">
        <FormField control={control} name="gst_rate" label="GST rate (%)">
          {(field) => (
            <NumberInput {...field} inputMode="decimal" step="any" className="h-8 text-xs" />
          )}
        </FormField>
        <FormField control={control} name="valid_days" label="Valid for (days)">
          {(field) => <NumberInput {...field} step={1} className="h-8 text-xs" />}
        </FormField>
      </FieldGroup>
      <FormField control={control} name="notes" label="Notes" required={false}>
        {(field) => (
          <Textarea
            {...field}
            rows={3}
            placeholder="Payment terms, delivery, warranty"
            className="text-xs"
          />
        )}
      </FormField>

      <QuoteTotal control={control} />
      <SubmitButton isSubmitting={isSubmitting} icon={Download01Icon} label="Download quote" />
    </form>
  );
}
