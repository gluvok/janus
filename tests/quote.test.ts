import { expect, test } from "vitest";
import { documentNumber } from "@/lib/document-number";
import {
  formatPaise,
  itemAmount,
  paginateQuote,
  quoteTotals,
  STANDARD_ITEMS,
  standardQuantity,
} from "@/lib/quote";
import { quoteSchema, type QuoteItem } from "@/lib/schemas/quote";

const item = (overrides: Partial<QuoteItem> = {}): QuoteItem => ({
  description: "Weighbridge camera",
  quantity: 1,
  unit_price: 100,
  ...overrides,
});
const quote = {
  customer_name: "Acme Sugar",
  customer_details: "",
  items: [item()],
  gst_rate: 18,
  valid_days: 30,
  notes: "",
};

test("amounts are exact paise", () => {
  expect(itemAmount({ quantity: 3, unit_price: 0.1 })).toBe(30);
  expect(itemAmount({ quantity: 1.5, unit_price: 1999.99 })).toBe(299_999);
  expect(itemAmount({ quantity: 10_000, unit_price: 9_999_999.99 })).toBe(9_999_999_990_000);
});

test("GST is charged on the subtotal and rounded to the paisa", () => {
  const items = [item({ quantity: 2, unit_price: 45_000 }), item({ unit_price: 0.33 })];
  expect(quoteTotals({ items, gst_rate: 18 })).toEqual({
    subtotal: 9_000_033,
    gst: 1_620_006,
    total: 10_620_039,
  });
  expect(quoteTotals({ items: [item()], gst_rate: 0 })).toEqual({
    subtotal: 10_000,
    gst: 0,
    total: 10_000,
  });
});

test("GST on the largest quotes is exact, though the subtotal times the rate is not", () => {
  // 389999999610325 × 1800 is past Number.MAX_SAFE_INTEGER: rounded directly, it is a paisa low.
  const items = [
    ...Array.from({ length: 39 }, () => item({ quantity: 10_000, unit_price: 9_999_999.99 })),
    item({ unit_price: 3.25 }),
  ];
  expect(quoteSchema.safeParse({ ...quote, items }).success).toBe(true);
  expect(quoteTotals({ items, gst_rate: 18 })).toEqual({
    subtotal: 389_999_999_610_325,
    gst: 70_199_999_929_859,
    total: 460_199_999_540_184,
  });
});

test("one device costs 50,000 with 10,000 maintenance and three 4,000 cameras", () => {
  expect(STANDARD_ITEMS.map((row) => [row.quantity, row.unit_price])).toEqual([
    [1, 50_000],
    [1, 10_000],
    [3, 4_000],
  ]);
  expect(quoteTotals({ items: STANDARD_ITEMS, gst_rate: 18 }).subtotal).toBe(7_200_000);
});

test("price-list quantities follow the device count, and other rows are left alone", () => {
  expect(STANDARD_ITEMS.map((row) => standardQuantity(row.description, 4))).toEqual([4, 4, 12]);
  expect(standardQuantity("Cabling", 4)).toBeUndefined();
});

test("rupees are grouped in lakhs and crores", () => {
  expect(formatPaise(123_456_789)).toBe("₹12,34,567.89");
});

test("the quote number is the local time to the second", () => {
  expect(documentNumber("Q", new Date(2026, 11, 22, 10, 48, 31))).toBe("Q-20261222-104831");
});

test.each([
  ["no customer", { customer_name: "  " }],
  ["no items", { items: [] }],
  ["an empty quantity", { items: [item({ quantity: Number.NaN })] }],
  ["a zero quantity", { items: [item({ quantity: 0 })] }],
  ["a negative price", { items: [item({ unit_price: -1 })] }],
  ["a price in fractions of a paisa", { items: [item({ unit_price: 1.005 })] }],
  ["GST over 100%", { gst_rate: 101 }],
  ["part of a day", { valid_days: 1.5 }],
  ["notes too tall for a page", { notes: "a\n".repeat(20) + "a" }],
])("a quote with %s is refused", (_, overrides) => {
  expect(quoteSchema.safeParse(quote).success).toBe(true);
  expect(quoteSchema.safeParse({ ...quote, ...overrides }).success).toBe(false);
});

test("a short quote is one page, and a long one keeps every row in order", () => {
  expect(paginateQuote(quote)).toEqual([quote.items]);

  const items = Array.from({ length: 40 }, (_, i) => item({ description: `Row ${i}` }));
  const pages = paginateQuote({ ...quote, items });
  expect(pages.length).toBeGreaterThan(1);
  expect(pages.flat()).toEqual(items);
});

test("totals and notes that don't fit move to a new page with the last row", () => {
  const notes = Array(12).fill("Payment terms").join("\n");
  const sizes = (count: number) =>
    paginateQuote({ ...quote, items: Array.from({ length: count }, () => item()), notes }).map(
      (page) => page.length,
    );
  expect(sizes(11)).toEqual([11]);
  expect(sizes(12)).toEqual([11, 1]);
  expect(sizes(40)).toEqual([23, 16, 1]);
});

test("long descriptions in capitals are given the three lines each that they take", () => {
  // 65px a row on the page, measured in a browser: twelve leave no room for the totals.
  const description = "SUPPLY AND COMMISSIONING OF WEIGHBRIDGE CAMERA MOUNTING POLE, 6 METRE";
  const sizes = (count: number) =>
    paginateQuote({
      ...quote,
      items: Array.from({ length: count }, () => item({ description })),
    }).map((page) => page.length);
  expect(sizes(9)).toEqual([9]);
  expect(sizes(12)).toEqual([11, 1]);
  expect(Math.max(...sizes(40))).toBeLessThanOrEqual(13);
});

test("a customer name of two lines leaves room for one row less", () => {
  const items = Array.from({ length: 40 }, () => item());
  const customer_details = Array(5).fill("Plot 14").join("\n");
  const firstPage = (customer_name: string) =>
    paginateQuote({ ...quote, customer_name, customer_details, items })[0].length;
  expect(firstPage("Acme Sugar")).toBe(21);
  expect(firstPage("SAHAKARI SAKHAR KARKHANA ".repeat(4).trim())).toBe(20);
});
