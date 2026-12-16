import * as React from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";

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
    // Shown by the browser's print preview and PDF viewer in place of the blob address.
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

    pdf.autoPrint();
    const blob = pdf.output("blob");
    const blobUrl = URL.createObjectURL(blob);

    const openFallbackWindow = () => {
      window.open(blobUrl, "_blank", "noopener,noreferrer");
    };

    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    iframe.setAttribute("aria-hidden", "true");
    iframe.title = fileName;

    const cleanup = () => {
      if (document.body.contains(iframe)) {
        document.body.removeChild(iframe);
      }
      URL.revokeObjectURL(blobUrl);
    };

    iframe.onload = () => {
      try {
        const win = iframe.contentWindow;
        if (!win) {
          openFallbackWindow();
          return;
        }
        win.focus();
        win.print();
      } catch {
        openFallbackWindow();
      } finally {
        setTimeout(cleanup, 60_000);
      }
    };

    iframe.onerror = () => {
      openFallbackWindow();
      setTimeout(cleanup, 60_000);
    };

    iframe.src = blobUrl;
    document.body.appendChild(iframe);
  } finally {
    root.unmount();
    if (document.body.contains(offscreenContainer)) {
      document.body.removeChild(offscreenContainer);
    }
  }
}
