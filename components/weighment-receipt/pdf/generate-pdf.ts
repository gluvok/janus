import * as React from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import html2canvas from "html2canvas-pro";
import jsPDF from "jspdf";
import { http } from "@/lib/http";

/**
 * Stores the slip in R2 and returns the address it is served at, which ends in its file name:
 * Chrome's PDF viewer suggests an address's last segment when Download is used, but a random id
 * for a blob: address.
 */
async function uploadSlip(blob: Blob, fileName: string): Promise<string> {
  const form = new FormData();
  form.append("name", fileName);
  form.append("file", blob, fileName);
  const { data } = await http.post<{ data: { url: string } }>("/api/slips/upload", form);
  return data.data.url;
}

/** Shows the slip from memory, as a blob: address, kept until its tab is closed. */
function openFromMemory(blob: Blob, tab: Window | null): void {
  const blobUrl = URL.createObjectURL(blob);
  const viewer = tab && !tab.closed ? tab : window.open(blobUrl, "_blank");
  if (!viewer) {
    URL.revokeObjectURL(blobUrl);
    throw popupBlocked();
  }
  if (viewer === tab) viewer.location.href = blobUrl;
  // The viewer reads the file again when Download is used, so keep it while the tab lives.
  const watch = window.setInterval(() => {
    if (viewer.closed) {
      window.clearInterval(watch);
      URL.revokeObjectURL(blobUrl);
    }
  }, 10_000);
}

const popupBlocked = () =>
  new Error("The browser blocked the slip's tab. Allow pop-ups for this site and try again.");

export async function generateReceiptPdf(
  receiptElement: React.ReactElement,
  fileName: string,
  /** Opened during the click, since a tab opened once the PDF is ready is blocked as a pop-up. */
  tab: Window | null,
): Promise<void> {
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
    // The PDF viewer shows this as the tab title in place of the blob address.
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

    const blob = pdf.output("blob");
    const fileUrl = await uploadSlip(blob, fileName).catch((err: unknown) => {
      // The slip still opens, only under a random file name: printing must not depend on R2.
      console.warn("[generateReceiptPdf] Slip upload failed; opening it from memory.", err);
      return null;
    });
    if (!fileUrl) {
      openFromMemory(blob, tab);
      return;
    }
    const viewer = tab && !tab.closed ? tab : window.open(fileUrl, "_blank");
    if (!viewer) throw popupBlocked();
    if (viewer === tab) viewer.location.href = fileUrl;
  } finally {
    root.unmount();
    if (document.body.contains(offscreenContainer)) {
      document.body.removeChild(offscreenContainer);
    }
  }
}
