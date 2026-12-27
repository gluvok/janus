"use client";

import { useForm, useWatch, type Control } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Download01Icon } from "@hugeicons/core-free-icons";
import { FormRequiredNotice, SubmitButton } from "@/components/forms";
import { formatPaise, quoteTotals, STANDARD_ITEMS } from "@/lib/quote";
import { quoteSchema, type Quote } from "@/lib/schemas/quote";
import { FormSummaryRail } from "../shared/form-actions";
import { MultilineField, NumberField, TextField } from "../shared/form-fields";
import { FormSection } from "../shared/form-section";
import { runDownload } from "../shared/run-download";
import { useReportUnsaved } from "../shared/unsaved-forms";
import { DevicesField } from "./devices-field";
import { QuoteItemsFields } from "./quote-items-fields";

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
    <div className="flex flex-col gap-0.5 tabular-nums lg:gap-4">
      <div className="flex flex-col gap-0.5">
        <span className="hidden text-xs text-muted-foreground lg:block">Estimated total</span>
        <span className="font-heading text-lg leading-tight font-bold tracking-tight text-foreground lg:text-2xl">
          {formatPaise(total)}
        </span>
        <span className="text-xs text-muted-foreground lg:hidden">
          {formatPaise(subtotal)} + {formatPaise(gst)} GST
        </span>
      </div>
      <dl className="hidden flex-col gap-2 border-t border-border/80 pt-3 text-xs lg:flex">
        <div className="flex items-center justify-between gap-2">
          <dt className="text-muted-foreground">Subtotal</dt>
          <dd className="font-medium text-foreground">{formatPaise(subtotal)}</dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="text-muted-foreground">GST ({gstRate || 0}%)</dt>
          <dd className="font-medium text-foreground">{formatPaise(gst)}</dd>
        </div>
      </dl>
    </div>
  );
}

export function QuoteStep() {
  const form = useForm<Quote>({
    resolver: zodResolver(quoteSchema),
    defaultValues: {
      customer_name: "",
      customer_details: "",
      items: STANDARD_ITEMS,
      gst_rate: 18,
      valid_days: 30,
      notes: "",
    },
  });
  const {
    control,
    handleSubmit,
    formState: { isSubmitting, isDirty },
  } = form;
  useReportUnsaved(isDirty);

  const onSubmit = (quote: Quote) =>
    runDownload(async () => {
      const { downloadQuote } = await import("./download-quote");
      await downloadQuote(quote);
    });

  return (
    <form
      noValidate
      onSubmit={handleSubmit(onSubmit)}
      className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start"
    >
      <div className="@container flex min-w-0 flex-col gap-6 rounded-xl border border-border/80 bg-card p-5 sm:p-6">
        <FormRequiredNotice />
        <FormSection title="Customer">
          <TextField
            control={control}
            name="customer_name"
            label="Name"
            placeholder="e.g. Acme Sugar"
          />
          <MultilineField
            control={control}
            name="customer_details"
            label="Details"
            required={false}
            rows={2}
            placeholder="Address, contact person, GSTIN"
          />
        </FormSection>

        <FormSection title="Items" className="gap-5">
          <DevicesField form={form} />
          <QuoteItemsFields control={control} />
        </FormSection>

        <FormSection title="Terms">
          <div className="grid grid-cols-2 gap-3">
            <NumberField
              control={control}
              name="gst_rate"
              label="GST rate (%)"
              inputMode="decimal"
              step="any"
            />
            <NumberField control={control} name="valid_days" label="Valid for (days)" />
          </div>
          <MultilineField
            control={control}
            name="notes"
            label="Notes"
            required={false}
            rows={3}
            placeholder="Payment terms, delivery, warranty"
          />
        </FormSection>
      </div>

      <FormSummaryRail summary={<QuoteTotal control={control} />}>
        <SubmitButton
          isSubmitting={isSubmitting}
          icon={Download01Icon}
          label="Download quote"
          className="h-9 sm:w-auto sm:px-4 lg:w-full"
        />
      </FormSummaryRail>
    </form>
  );
}
