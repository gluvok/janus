import type { Quote } from "@/lib/schemas/quote";
import { downloadDocument } from "../shared/download-document";
import { QuoteView } from "./quote-view";

export function downloadQuote(quote: Quote): Promise<void> {
  return downloadDocument({
    title: "Quote",
    numberPrefix: "Q",
    recipient: quote.customer_name,
    render: (issue) => <QuoteView quote={quote} {...issue} />,
  });
}
