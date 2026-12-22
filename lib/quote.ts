import { format } from "date-fns";
import type { Quote, QuoteItem } from "./schemas/quote.ts";

const rupeeFormat = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

export function formatPaise(paise: number): string {
  return rupeeFormat.format(paise / 100);
}

const toHundredths = (value: number) => Math.round(value * 100);

/** A row's amount in whole paise, so that totals add up without floating-point drift. */
export function itemAmount({ quantity, unit_price }: Omit<QuoteItem, "description">): number {
  return Math.round((toHundredths(quantity) * toHundredths(unit_price)) / 100);
}

/** All in paise. The subtotal adds the rounded row amounts, so it matches the printed rows. */
export function quoteTotals({ items, gst_rate }: Pick<Quote, "items" | "gst_rate">) {
  const subtotal = items.reduce((sum, item) => sum + itemAmount(item), 0);
  const gst = Math.round((subtotal * toHundredths(gst_rate)) / 10_000);
  return { subtotal, gst, total: subtotal + gst };
}

/** Quotes aren't stored, so the number is the local time to the second: Q-20261222-104831. */
export function quoteNumber(at: Date): string {
  return `Q-${format(at, "yyyyMMdd-HHmmss")}`;
}

/** Lines `text` takes when each holds about `perLine` characters. */
function wrappedLines(text: string, perLine: number): number {
  return text
    .split("\n")
    .reduce((lines, line) => lines + Math.max(1, Math.ceil(line.length / perLine)), 0);
}

// Heights in px on the 1123px page, matching the classes in quote-view.tsx. Each is rounded up
// and characters per line rounded down, so an estimate that is off leaves space, not an overlap.
const FIRST_PAGE_SPACE = 800;
const NEXT_PAGE_SPACE = 900;
const TOTALS_HEIGHT = 130;
const LINE_HEIGHT = 16;

/**
 * Splits the rows into pages. The last page also carries the totals and notes, and always has
 * at least one row, so the totals never stand alone.
 */
export function paginateQuote({
  customer_details,
  items,
  notes,
}: Pick<Quote, "customer_details" | "items" | "notes">): QuoteItem[][] {
  const pages: QuoteItem[][] = [[]];
  let space = FIRST_PAGE_SPACE - wrappedLines(customer_details, 70) * LINE_HEIGHT;
  const rowHeight = (item: QuoteItem) => 18 + wrappedLines(item.description, 36) * LINE_HEIGHT;

  for (const item of items) {
    if (rowHeight(item) > space) {
      pages.push([]);
      space = NEXT_PAGE_SPACE;
    }
    pages[pages.length - 1].push(item);
    space -= rowHeight(item);
  }

  const notesHeight = notes ? 60 + wrappedLines(notes, 80) * LINE_HEIGHT : 0;
  const lastPage = pages[pages.length - 1];
  if (TOTALS_HEIGHT + notesHeight > space && lastPage.length > 1) {
    pages.push(lastPage.splice(-1));
  }
  return pages;
}
