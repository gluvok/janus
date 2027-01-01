import { Calendar01Icon, NoteIcon, UserIcon } from "@hugeicons/core-free-icons";
import { addDays } from "date-fns";
import { ReceiptBranding } from "@/components/weighment-receipt/sections/branding";
import { PageFooterLine } from "@/components/weighment-receipt/sections/page-footer";
import { ReceiptIcon, ReceiptSection } from "@/components/weighment-receipt/sections/section";
import { ReceiptPage } from "@/components/weighment-receipt/views/receipt-page";
import { formatPaise, itemAmount, paginateQuote, quoteTotals, toPaise } from "@/lib/quote";
import { formatIndianNumber } from "@/lib/salary/rupees";
import type { Quote, QuoteItem } from "@/lib/schemas/quote";

const QUOTE_DATE_FORMAT = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

function QuoteHeader({
  quote,
  number,
  issuedAt,
}: {
  quote: Quote;
  number: string;
  issuedAt: Date;
}) {
  return (
    <>
      <div className="flex items-start justify-between gap-4">
        <ReceiptBranding />
        <span className="flex shrink-0 items-center gap-1 font-mono text-2xs text-paper-muted">
          <ReceiptIcon icon={Calendar01Icon} />
          {QUOTE_DATE_FORMAT.format(issuedAt)}
        </span>
      </div>
      <div className="flex items-end justify-between gap-4">
        <span className="font-heading text-lg leading-tight font-bold tracking-tight">
          Quotation
        </span>
        <span translate="no" className="font-mono text-sm font-bold text-paper-green">
          {number}
        </span>
      </div>
      <ReceiptSection title="Quotation For" icon={UserIcon}>
        <div className="flex flex-col gap-1 wrap-anywhere">
          <span className="text-sm font-semibold">{quote.customer_name}</span>
          {quote.customer_details ? (
            <span className="leading-4 whitespace-pre-line text-paper-muted">
              {quote.customer_details}
            </span>
          ) : null}
        </div>
      </ReceiptSection>
    </>
  );
}

const ROW = "grid grid-cols-[2rem_1fr_4.5rem_8rem_9rem] gap-3 px-4 py-2 leading-4";

/** `firstRow` is the number of the first row, as the numbering runs on across pages. */
function QuoteItems({ items, firstRow }: { items: QuoteItem[]; firstRow: number }) {
  return (
    // shrink-0, or a table too tall for its page would clip its last rows instead of overflowing it,
    // which is what generateReceiptPdf refuses.
    <div className="shrink-0 overflow-hidden rounded-lg border border-paper-edge">
      <div className={`${ROW} bg-paper-green font-heading font-semibold text-white`}>
        <span>#</span>
        <span>Description</span>
        <span className="text-right">Qty</span>
        <span className="text-right">Unit Price</span>
        <span className="text-right">Amount</span>
      </div>
      {items.map((item, index) => (
        <div key={firstRow + index} className={`${ROW} border-t border-paper-line font-mono`}>
          <span className="text-paper-muted">{firstRow + index}</span>
          <span className="font-sans wrap-anywhere">{item.description}</span>
          <span className="text-right">{formatIndianNumber(item.quantity)}</span>
          <span className="text-right">{formatPaise(toPaise(item.unit_price))}</span>
          <span className="text-right font-semibold">{formatPaise(itemAmount(item))}</span>
        </div>
      ))}
    </div>
  );
}

function QuoteTotals({ quote }: { quote: Quote }) {
  const { subtotal, gst, total } = quoteTotals(quote);
  return (
    <div className="ml-auto flex w-80 flex-col gap-2 px-4 font-mono">
      <div className="flex justify-between">
        <span className="font-sans text-paper-muted">Subtotal</span>
        <span>{formatPaise(subtotal)}</span>
      </div>
      <div className="flex justify-between">
        <span className="font-sans text-paper-muted">
          GST ({formatIndianNumber(quote.gst_rate)}%)
        </span>
        <span>{formatPaise(gst)}</span>
      </div>
      <div className="flex items-baseline justify-between border-t border-paper-edge pt-2 font-bold text-paper-green">
        <span className="font-heading text-sm">Total</span>
        <span className="text-lg">{formatPaise(total)}</span>
      </div>
    </div>
  );
}

/** The quotation as A4 pages, for generateReceiptPdf. Its colors are the slip’s literal hexes. */
export function QuoteView({
  quote,
  number,
  issuedAt,
}: {
  quote: Quote;
  number: string;
  issuedAt: Date;
}) {
  const pages = paginateQuote(quote);
  const numberedPages: Array<{ items: QuoteItem[]; firstRow: number }> = [];
  let rowCursor = 1;
  for (const items of pages) {
    numberedPages.push({ items, firstRow: rowCursor });
    rowCursor += items.length;
  }
  return (
    <div className="flex flex-col gap-6">
      {numberedPages.map(({ items, firstRow }, index) => (
        <ReceiptPage key={firstRow}>
          {index === 0 ? (
            <QuoteHeader quote={quote} number={number} issuedAt={issuedAt} />
          ) : (
            <div className="flex items-center justify-between">
              <ReceiptBranding size="compact" />
              <span translate="no" className="font-mono text-2xs font-semibold">
                {number}
              </span>
            </div>
          )}
          <QuoteItems items={items} firstRow={firstRow} />
          {index === numberedPages.length - 1 ? (
            <>
              <QuoteTotals quote={quote} />
              {quote.notes ? (
                <ReceiptSection title="Notes" icon={NoteIcon}>
                  <span className="leading-4 whitespace-pre-line wrap-anywhere">{quote.notes}</span>
                </ReceiptSection>
              ) : null}
            </>
          ) : null}
          <PageFooterLine
            label="Computer-generated quotation"
            page={index + 1}
            totalPages={numberedPages.length}
          >
            <ReceiptIcon icon={Calendar01Icon} />
            <span>Valid until {QUOTE_DATE_FORMAT.format(addDays(issuedAt, quote.valid_days))}</span>
          </PageFooterLine>
        </ReceiptPage>
      ))}
    </div>
  );
}
