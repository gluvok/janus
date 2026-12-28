import { Calendar01Icon, NoteIcon, UserIcon } from "@hugeicons/core-free-icons";
import { addDays, format } from "date-fns";
import { ReceiptBranding } from "@/components/weighment-receipt/sections/branding";
import { PageFooterLine } from "@/components/weighment-receipt/sections/page-footer";
import { ReceiptIcon, ReceiptSection } from "@/components/weighment-receipt/sections/section";
import { ReceiptPage } from "@/components/weighment-receipt/views/receipt-page";
import { formatPaise, itemAmount, paginateQuote, quoteTotals } from "@/lib/quote";
import type { Quote, QuoteItem } from "@/lib/schemas/quote";
import { formatNumber } from "@/lib/utils";

const formatDay = (date: Date) => format(date, "d MMM yyyy");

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
        <span className="flex shrink-0 items-center gap-1 font-mono text-2xs text-paper-muted tabular-nums">
          <ReceiptIcon icon={Calendar01Icon} />
          {formatDay(issuedAt)}
        </span>
      </div>
      <div className="flex items-end justify-between gap-4">
        <span className="font-heading text-lg leading-tight font-bold tracking-tight">
          Quotation
        </span>
        <span className="font-mono text-sm font-bold text-paper-green tabular-nums">{number}</span>
      </div>
      <ReceiptSection title="Quotation For" icon={UserIcon}>
        <div className="flex flex-col gap-1 wrap-anywhere">
          <span className="text-sm font-semibold">{quote.customer_name}</span>
          {quote.customer_details && (
            <span className="leading-4 whitespace-pre-line text-paper-muted">
              {quote.customer_details}
            </span>
          )}
        </div>
      </ReceiptSection>
    </>
  );
}

const ROW = "grid grid-cols-[2rem_1fr_4.5rem_8rem_9rem] gap-3 px-4 py-2 leading-4";

/** `firstRow` is the number of the first row, as the numbering runs on across pages. */
function QuoteItems({ items, firstRow }: { items: QuoteItem[]; firstRow: number }) {
  return (
    <div className="overflow-hidden rounded-lg border border-paper-edge">
      <div className={`${ROW} bg-paper-green font-heading font-semibold text-white`}>
        <span>#</span>
        <span>Description</span>
        <span className="text-right">Qty</span>
        <span className="text-right">Unit Price</span>
        <span className="text-right">Amount</span>
      </div>
      {items.map((item, index) => (
        <div
          key={firstRow + index}
          className={`${ROW} border-t border-paper-line font-mono tabular-nums`}
        >
          <span className="text-paper-muted">{firstRow + index}</span>
          <span className="font-sans wrap-anywhere">{item.description}</span>
          <span className="text-right">{formatNumber(item.quantity)}</span>
          <span className="text-right">{formatPaise(Math.round(item.unit_price * 100))}</span>
          <span className="text-right font-semibold">{formatPaise(itemAmount(item))}</span>
        </div>
      ))}
    </div>
  );
}

function QuoteTotals({ quote }: { quote: Quote }) {
  const { subtotal, gst, total } = quoteTotals(quote);
  return (
    <div className="ml-auto flex w-80 flex-col gap-2 px-4 font-mono tabular-nums">
      <div className="flex justify-between">
        <span className="font-sans text-paper-muted">Subtotal</span>
        <span>{formatPaise(subtotal)}</span>
      </div>
      <div className="flex justify-between">
        <span className="font-sans text-paper-muted">GST ({quote.gst_rate}%)</span>
        <span>{formatPaise(gst)}</span>
      </div>
      <div className="flex items-baseline justify-between border-t border-paper-edge pt-2 font-bold text-paper-green">
        <span className="font-heading text-sm">Total</span>
        <span className="text-lg">{formatPaise(total)}</span>
      </div>
    </div>
  );
}

/** The quotation as A4 pages, for generateReceiptPdf. Its colours are the slip's literal hexes. */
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
  return (
    <div className="flex flex-col gap-6">
      {pages.map((items, index) => {
        const firstRow = pages.slice(0, index).flat().length + 1;
        return (
          <ReceiptPage key={firstRow}>
            {index === 0 ? (
              <QuoteHeader quote={quote} number={number} issuedAt={issuedAt} />
            ) : (
              <div className="flex items-center justify-between">
                <ReceiptBranding size="compact" />
                <span className="font-mono text-2xs font-semibold tabular-nums">{number}</span>
              </div>
            )}
            <QuoteItems items={items} firstRow={firstRow} />
            {index === pages.length - 1 && (
              <>
                <QuoteTotals quote={quote} />
                {quote.notes && (
                  <ReceiptSection title="Notes" icon={NoteIcon}>
                    <span className="leading-4 whitespace-pre-line wrap-anywhere">
                      {quote.notes}
                    </span>
                  </ReceiptSection>
                )}
              </>
            )}
            <PageFooterLine
              label="Computer-generated quotation"
              page={index + 1}
              totalPages={pages.length}
            >
              <ReceiptIcon icon={Calendar01Icon} />
              <span>Valid until {formatDay(addDays(issuedAt, quote.valid_days))}</span>
            </PageFooterLine>
          </ReceiptPage>
        );
      })}
    </div>
  );
}
