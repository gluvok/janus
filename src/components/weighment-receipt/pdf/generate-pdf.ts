import * as React from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";

/** How long the file stays in memory after the download starts, so the browser can finish reading it. */
const RELEASE_AFTER_MS = 60_000;

/** Saves the slip straight to the computer under its file name, with no tab or viewer. */
function saveSlip(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), RELEASE_AFTER_MS);
}

export async function generateReceiptPdf(
  receiptElement: React.ReactElement,
  fileName: string,
): Promise<void> {
  // Both libraries are big and only a download needs them, so they load here and nowhere else.
  const [{ default: html2canvas }, { default: jsPDF }] = await Promise.all([
    import("html2canvas-pro"),
    import("jspdf"),
  ]);
  const offscreenContainer = document.createElement("div");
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
      throw new Error("Unable to locate receipt template pages for rendering.");
    }

    const pdf = new jsPDF("p", "mm", "a4");
    // PDF viewers show the title in place of the file name once it is opened.
    pdf.setProperties({
      title: fileName.replace(/\.pdf$/, ""),
      subject: "Scale slip",
      creator: "Mesto Automations",
    });
    const pdfWidth = 210;
    const pdfHeight = 297;

    for (let i = 0; i < pageElements.length; i++) {
      const pageEl = pageElements[i];
      const canvas = await html2canvas(pageEl, {
        scale: 3,
        useCORS: true,
        allowTaint: true,
        backgroundColor: "#ffffff",
        logging: false,
      });

      const imgData = canvas.toDataURL("image/jpeg", 0.95);
      if (i > 0) {
        pdf.addPage();
      }
      pdf.addImage(imgData, "JPEG", 0, 0, pdfWidth, pdfHeight);
    }

    saveSlip(pdf.output("blob"), fileName);
  } finally {
    root.unmount();
    offscreenContainer.remove();
  }
}
