import type { Quote, QuoteItem } from "./schemas/quote.ts";

const rupeeFormat = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

export function formatPaise(paise: number): string {
  return rupeeFormat.format(paise / 100);
}

/** Mesto's price list, in rupees before GST, with how many of each one device needs. */
const PRICE_LIST = [
  { description: "Weighbridge automation device", perDevice: 1, unit_price: 50_000 },
  { description: "Annual maintenance, per device", perDevice: 1, unit_price: 10_000 },
  {
    description: "Camera (front, rear and weighbridge indicator)",
    perDevice: 3,
    unit_price: 4_000,
  },
];

/** The rows a new quote starts with, for one device. */
export const STANDARD_ITEMS: QuoteItem[] = PRICE_LIST.map(({ perDevice, ...item }) => ({
  ...item,
  quantity: perDevice,
}));

/** How many of a price-list row `devices` devices need; undefined for any other row. */
export function standardQuantity(description: string, devices: number): number | undefined {
  const listed = PRICE_LIST.find((item) => item.description === description);
  return listed && listed.perDevice * devices;
}

export const toPaise = (value: number) => Math.round(value * 100);

/** A row’s amount in whole paise, so that totals add up without floating-point drift. */
export function itemAmount({ quantity, unit_price }: Omit<QuoteItem, "description">): number {
  return Math.round((toPaise(quantity) * toPaise(unit_price)) / 100);
}

/** All in paise. The subtotal adds the rounded row amounts, so it matches the printed rows. */
export function quoteTotals({ items, gst_rate }: Pick<Quote, "items" | "gst_rate">) {
  const subtotal = items.reduce((sum, item) => sum + itemAmount(item), 0);
  const rate = toPaise(gst_rate);
  // Split quotient and remainder so intermediate multiplication stays within safe integers.
  const q = Math.floor(subtotal / 10_000);
  const rem = subtotal % 10_000;
  const gst = q * rate + Math.round((rem * rate) / 10_000);
  return { subtotal, gst, total: subtotal + gst };
}

/** Lines `text` takes when each holds about `perLine` characters. */
function wrappedLines(text: string, perLine: number): number {
  return text
    .split("\n")
    .reduce((lines, line) => lines + Math.max(1, Math.ceil(line.length / perLine)), 0);
}

// Heights in px on the 1123px page, matching the classes in quote-view.tsx. The table clips rows
// that don't fit, so estimates must err on the tall side: characters per line are counted for
// text in capitals, which is wider, and mixed case leaves some space unused.
const FIRST_PAGE_SPACE = 800;
const NEXT_PAGE_SPACE = 900;
const TOTALS_HEIGHT = 130;
const LINE_HEIGHT = 16;
const NAME_LINE_HEIGHT = 20;

/**
 * Splits the rows into pages. The last page also carries the totals and notes, and always has
 * at least one row, so the totals never stand alone.
 */
export function paginateQuote({
  customer_name,
  customer_details,
  items,
  notes,
}: Pick<Quote, "customer_name" | "customer_details" | "items" | "notes">): QuoteItem[][] {
  const pages: QuoteItem[][] = [[]];
  // FIRST_PAGE_SPACE already leaves out the name's first line.
  let space =
    FIRST_PAGE_SPACE -
    (wrappedLines(customer_name, 60) - 1) * NAME_LINE_HEIGHT -
    wrappedLines(customer_details, 70) * LINE_HEIGHT;
  const rowHeight = (item: QuoteItem) => 18 + wrappedLines(item.description, 24) * LINE_HEIGHT;

  for (const item of items) {
    const height = rowHeight(item);
    if (height > space) {
      pages.push([]);
      space = NEXT_PAGE_SPACE;
    }
    pages[pages.length - 1].push(item);
    space -= height;
  }

  const notesHeight = notes ? 60 + wrappedLines(notes, 80) * LINE_HEIGHT : 0;
  const lastPage = pages[pages.length - 1];
  if (TOTALS_HEIGHT + notesHeight > space && lastPage.length > 1) {
    pages.push(lastPage.splice(-1));
  }
  return pages;
}
