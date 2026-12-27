import type * as React from "react";
import { cn } from "@/lib/utils";

/** One A4 page at 96 dpi. generateReceiptPdf finds pages by the `receipt-page` class. */
export function ReceiptPage({
  compact = false,
  children,
}: {
  compact?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "receipt-page bg-white text-paper-ink flex flex-col font-sans text-xs relative box-border w-[794px] h-[1123px] min-h-[1123px] max-h-[1123px]",
        compact ? "p-6 gap-3" : "p-8 gap-4",
      )}
    >
      <div className="absolute inset-x-0 top-0 h-[3px] bg-paper-green" />
      {children}
    </div>
  );
}
