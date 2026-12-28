import type * as React from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import html2canvas from "html2canvas-pro";
import jsPDF from "jspdf";
import { downloadFile } from "@/lib/download-file";

export async function generateReceiptPdf(
  receiptElement: React.ReactElement,
  fileName: string,
  subject = "Scale slip",
): Promise<void> {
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
    // Commit synchronously so the pages and their images exist before we wait on them.
    flushSync(() => root.render(receiptElement));

    await document.fonts.ready;

    const images = Array.from(offscreenContainer.querySelectorAll("img"));
    // decode() settles once each image is ready to paint; a broken image must not block the slip.
    await Promise.all(images.map((img) => img.decode().catch(() => undefined)));

    const pageElements = offscreenContainer.querySelectorAll<HTMLElement>(".receipt-page");
    if (pageElements.length === 0) {
      throw new Error(
        "Could not render the slip layout. Refresh the page and try downloading again.",
      );
    }

    const pdf = new jsPDF("p", "mm", "a4");
    // PDF viewers show the title in place of the file name once it is opened.
    pdf.setProperties({
      title: fileName.replace(/\.pdf$/, ""),
      subject,
      creator: "Mesto Automations",
    });
    const pdfWidth = 210;
    const pdfHeight = 297;

    for (let i = 0; i < pageElements.length; i++) {
      const pageEl = pageElements[i];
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
      if (i > 0) {
        pdf.addPage();
      }
      pdf.addImage(imgData, "JPEG", 0, 0, pdfWidth, pdfHeight);
    }

    downloadFile(pdf.output("blob"), fileName);
  } finally {
    root.unmount();
    offscreenContainer.remove();
  }
}
