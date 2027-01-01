"use client";

import { useId } from "react";
import { useForm, useWatch, type Control } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Download01Icon } from "@hugeicons/core-free-icons";
import { FormRequiredNotice, SubmitButton } from "@/components/forms";
import { FieldLegend, FieldSet } from "@/components/ui/field";
import { formatPaise, quoteTotals, STANDARD_ITEMS } from "@/lib/quote";
import { quoteSchema, type Quote } from "@/lib/schemas/quote";
import { FormSummaryRail } from "../shared/form-actions";
import { MultilineField, NumberField, TextField } from "../shared/form-fields";
import { runDownload } from "../shared/run-download";
import { SettledStatus } from "../shared/settled-status";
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
    <div className="flex flex-col gap-0.5 tabular-nums lg:gap-2.5">
      <SettledStatus text={`Estimated total ${formatPaise(total)}`} />
      <div className="flex flex-col gap-0.5">
        <span className="hidden text-xs text-muted-foreground lg:block">Estimated Total</span>
        <span className="font-heading text-base leading-tight font-bold tracking-tight text-foreground lg:text-xl">
          {formatPaise(total)}
        </span>
        <span className="text-xs text-muted-foreground lg:hidden">
          {formatPaise(subtotal)} + {formatPaise(gst)} GST
        </span>
      </div>
      <dl className="hidden flex-col gap-1.5 border-t border-border/80 pt-2.5 text-xs lg:flex">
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
  const itemsHeadingId = useId();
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
    getValues,
    setValue,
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
      className="grid w-full gap-4 lg:grid-cols-[minmax(0,1fr)_15rem] lg:items-start"
    >
      <div className="@container flex min-w-0 flex-col gap-4 rounded-xl border border-border/80 bg-card p-4">
        <FormRequiredNotice />
        <div className="grid gap-4 border-b border-border/80 pb-4 @2xl:grid-cols-2 @2xl:gap-x-5">
          <FieldSet className="gap-2.5">
            <FieldLegend className="mb-0 font-heading text-xs font-semibold tracking-tight text-foreground">
              Customer
            </FieldLegend>
            <div className="flex min-w-0 flex-col gap-2.5">
              <TextField
                control={control}
                name="customer_name"
                label="Name"
                placeholder="e.g. Acme Sugar…"
              />
              <MultilineField
                control={control}
                name="customer_details"
                label="Details"
                required={false}
                rows={2}
                placeholder="Address, contact person, GSTIN…"
              />
            </div>
          </FieldSet>

          <FieldSet className="gap-0 border-t border-border/80 pt-4 @2xl:border-t-0 @2xl:border-l @2xl:pt-0 @2xl:pl-5">
            <FieldLegend className="float-left mb-2.5 font-heading text-xs font-semibold tracking-tight text-foreground">
              Terms
            </FieldLegend>
            <div className="flex min-w-0 flex-col gap-2.5">
              <div className="grid grid-cols-2 gap-2.5">
                <NumberField
                  control={control}
                  name="gst_rate"
                  label="GST Rate (%)"
                  inputMode="decimal"
                  step="any"
                />
                <NumberField control={control} name="valid_days" label="Valid For (Days)" />
              </div>
              <MultilineField
                control={control}
                name="notes"
                label="Notes"
                required={false}
                rows={2}
                placeholder="Payment terms, delivery, warranty…"
              />
            </div>
          </FieldSet>
        </div>

        <section aria-labelledby={itemsHeadingId} className="flex min-w-0 flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              id={itemsHeadingId}
              className="font-heading text-xs font-semibold tracking-tight text-foreground"
            >
              Items
            </h2>
            <DevicesField control={control} getValues={getValues} setValue={setValue} />
          </div>
          <QuoteItemsFields control={control} />
        </section>
      </div>

      <FormSummaryRail summary={<QuoteTotal control={control} />}>
        <SubmitButton
          isSubmitting={isSubmitting}
          icon={Download01Icon}
          label="Download Quote"
          busyLabel="Preparing Quote…"
          className="sm:w-auto sm:px-3.5 lg:w-full"
        />
      </FormSummaryRail>
    </form>
  );
}
