import type * as React from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import html2canvas from "html2canvas-pro";
import jsPDF from "jspdf";
import { downloadFile } from "@/lib/download-file";
import { UserFacingError } from "@/lib/http";

/**
 * Saves the documents, in order, as one PDF. Resolves to how many images couldn’t be loaded and
 * are blank in it: a missing photo must not block the slip, but the user has to be told.
 */
export async function generateReceiptPdf(
  documents: React.ReactElement[],
  fileName: string,
  subject = "Scale slip",
): Promise<number> {
  const offscreenContainer = document.createElement("div");
  offscreenContainer.setAttribute("aria-hidden", "true");
  offscreenContainer.inert = true;
  offscreenContainer.style.position = "fixed";
  offscreenContainer.style.left = "-9999px";
  offscreenContainer.style.top = "0";
  offscreenContainer.style.zIndex = "-9999";
  offscreenContainer.style.backgroundColor = "#ffffff";
  offscreenContainer.style.color = "#1f241d";
  offscreenContainer.style.colorScheme = "light";
  offscreenContainer.className = "font-sans antialiased";
  document.body.appendChild(offscreenContainer);

  const root = createRoot(offscreenContainer);
  try {
    const pdf = new jsPDF("p", "mm", "a4");
    // PDF viewers show the title in place of the file name once it is opened.
    pdf.setProperties({
      title: fileName.replace(/\.pdf$/, ""),
      subject,
      creator: "Mesto Automations",
    });
    const pdfWidth = 210;
    const pdfHeight = 297;
    let pageCount = 0;
    let blankImageCount = 0;

    // One document at a time, so a large batch never holds every slip's photos at once.
    for (const receiptElement of documents) {
      // Commit synchronously so the pages and their images exist before we wait on them.
      flushSync(() => root.render(receiptElement));

      await document.fonts.ready;

      const images = Array.from(offscreenContainer.querySelectorAll("img"));
      // decode() settles once each image is ready to paint; a broken image must not block the slip.
      await Promise.all(images.map((img) => img.decode().catch(() => undefined)));
      blankImageCount += images.filter((img) => img.naturalWidth === 0).length;

      const pageElements = offscreenContainer.querySelectorAll<HTMLElement>(".receipt-page");
      if (pageElements.length === 0) {
        throw new UserFacingError(
          "Could not render the slip layout. Refresh the page and try downloading again.",
        );
      }

      for (const pageEl of pageElements) {
        pageCount += 1;
        // Only the page's own box is captured. Both heights are rounded, hence the spare pixel.
        if (pageEl.scrollHeight > pageEl.clientHeight + 1) {
          throw new UserFacingError(
            `Page ${pageCount} has more text than fits. Shorten the text and download it again.`,
          );
        }

        const canvas = await html2canvas(pageEl, {
          scale: 3,
          useCORS: true,
          backgroundColor: "#ffffff",
          logging: false,
          // Each call clones the document: leave out the app behind and the other pages.
          ignoreElements: (el) =>
            (el.parentElement === document.body && el !== offscreenContainer) ||
            (el.classList.contains("receipt-page") && el !== pageEl),
        });

        const imgData = canvas.toDataURL("image/jpeg", 0.95);
        // Release the backing store before rendering the next page.
        canvas.width = 0;
        canvas.height = 0;
        if (pageCount > 1) {
          pdf.addPage();
        }
        pdf.addImage(imgData, "JPEG", 0, 0, pdfWidth, pdfHeight);
      }
    }

    downloadFile(pdf.output("blob"), fileName);
    return blankImageCount;
  } finally {
    root.unmount();
    offscreenContainer.remove();
  }
}
