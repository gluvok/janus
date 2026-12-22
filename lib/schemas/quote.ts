import * as z from "zod";

export const MAX_QUOTE_ITEMS = 40;
const MAX_QUANTITY = 10_000;
/** One crore: with MAX_QUANTITY, it keeps every amount in paise an exact integer. */
const MAX_UNIT_PRICE = 10_000_000;

/** Free text that wraps in the PDF, with a line limit so that it always fits on one page. */
const multilineSchema = (label: string, maxLength: number, maxLines: number) =>
  z
    .string()
    .trim()
    .max(maxLength, { error: `${label} must not exceed ${maxLength} characters` })
    .refine((text) => text.split("\n").length <= maxLines, {
      error: `${label} must not exceed ${maxLines} lines`,
    });

const quoteItemSchema = z.strictObject({
  description: z
    .string()
    .trim()
    .min(1, { error: "Enter a description" })
    .max(200, { error: "Description must not exceed 200 characters" }),
  quantity: z
    .number({ error: "Enter a quantity" })
    .positive({ error: "Must be more than 0" })
    .max(MAX_QUANTITY, { error: "At most 10,000" })
    .multipleOf(0.01, { error: "At most 2 decimals" }),
  unit_price: z
    .number({ error: "Enter a price" })
    .min(0, { error: "Can't be negative" })
    .max(MAX_UNIT_PRICE, { error: "At most ₹1 crore" })
    .multipleOf(0.01, { error: "At most 2 decimals" }),
});
export type QuoteItem = z.infer<typeof quoteItemSchema>;

export const quoteSchema = z.strictObject({
  customer_name: z
    .string()
    .trim()
    .min(1, { error: "Enter the customer's name" })
    .max(100, { error: "Customer name must not exceed 100 characters" }),
  customer_details: multilineSchema("Customer details", 300, 5),
  items: z.array(quoteItemSchema).min(1).max(MAX_QUOTE_ITEMS),
  gst_rate: z
    .number({ error: "Enter a GST rate" })
    .min(0, { error: "Can't be negative" })
    .max(100, { error: "At most 100%" })
    .multipleOf(0.01, { error: "At most 2 decimals" }),
  valid_days: z
    .int({ error: "Enter a whole number of days" })
    .min(1, { error: "At least 1 day" })
    .max(365, { error: "At most 365 days" }),
  notes: multilineSchema("Notes", 1000, 12),
});
export type Quote = z.infer<typeof quoteSchema>;
