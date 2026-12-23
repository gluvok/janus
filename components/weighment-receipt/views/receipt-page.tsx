import type * as React from "react";

/** One A4 page at 96 dpi. generateReceiptPdf finds pages by the `receipt-page` class. */
export function ReceiptPage({ children }: { children: React.ReactNode }) {
  return (
    <div className="receipt-page bg-white text-paper-ink p-8 flex flex-col gap-4 font-sans text-xs relative box-border w-[794px] h-[1123px] min-h-[1123px] max-h-[1123px]">
      <div className="absolute inset-x-0 top-0 h-[3px] bg-paper-green" />
      {children}
    </div>
  );
}
