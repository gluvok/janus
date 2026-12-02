import type * as React from "react";

/** Bordered block of the slip with a shaded title row. */
export function ReceiptSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-lg border border-[#cfccbf] bg-[#fcfbf8]">
      <div className="border-b border-[#cfccbf] bg-[#efede5] px-4 py-1.5 font-heading text-2xs font-bold tracking-wider text-[#1f241d] uppercase">
        {title}
      </div>
      <div className="p-4">{children}</div>
    </div>
  );
}
