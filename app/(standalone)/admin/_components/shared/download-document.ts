import type * as React from "react";
import { fileNamePart } from "@/components/weighment-receipt/pdf/file-names";
import { generateReceiptPdf } from "@/components/weighment-receipt/pdf/generate-pdf";
import { runPdfPrintJob } from "@/components/weighment-receipt/pdf/print-job";
import { documentNumber } from "@/lib/document-number";

/** Numbers a document, renders it and saves it as e.g. quote-Q-20261222-104831-AcmeSugar.pdf. */
export function downloadDocument({
  title,
  numberPrefix,
  recipient,
  render,
}: {
  /** In title case, as the toasts and the PDF's subject show it. */
  title: string;
  numberPrefix: string;
  recipient: string;
  render: (issue: { number: string; issuedAt: Date }) => React.ReactElement;
}): Promise<void> {
  const issuedAt = new Date();
  const number = documentNumber(numberPrefix, issuedAt);
  const name = title.toLowerCase();
  const fileName = [name.replaceAll(" ", "-"), number, fileNamePart(recipient)]
    .filter(Boolean)
    .join("-");
  return runPdfPrintJob({
    documentName: title,
    preparingDescription: `Preparing ${name} ${number}…`,
    readyDescription: `${title} ${number} saved to your downloads.`,
    errorFallback: `Couldn’t prepare the ${name}. Try again in a moment.`,
    render: () => generateReceiptPdf([render({ number, issuedAt })], `${fileName}.pdf`, title),
  });
}
