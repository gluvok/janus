import { fileNamePart } from "@/components/weighment-receipt/pdf/file-names";
import { generateReceiptPdf } from "@/components/weighment-receipt/pdf/generate-pdf";
import { runPdfPrintJob } from "@/components/weighment-receipt/pdf/print-job";
import { quoteNumber } from "@/lib/quote";
import type { Quote } from "@/lib/schemas/quote";
import { QuoteView } from "./quote-view";

export function downloadQuote(quote: Quote): Promise<void> {
  const issuedAt = new Date();
  const number = quoteNumber(issuedAt);
  const fileName = ["quote", number, fileNamePart(quote.customer_name)].filter(Boolean).join("-");
  return runPdfPrintJob({
    documentName: "Quote",
    preparingDescription: `Preparing quote ${number}...`,
    readyDescription: `Quote ${number} saved to your downloads.`,
    errorFallback: "Failed to prepare the quote.",
    render: () =>
      generateReceiptPdf(
        <QuoteView quote={quote} number={number} issuedAt={issuedAt} />,
        `${fileName}.pdf`,
        "Quotation",
      ),
  });
}
