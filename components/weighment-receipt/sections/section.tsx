import type * as React from "react";
import { InkStroke } from "@/components/ink";

/** Bordered block of the slip, titled with a short brush stroke. */
export function ReceiptSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-[#cfccbf] bg-[#fcfbf8] p-4">
      <div className="flex flex-col gap-0.5">
        <span className="font-heading text-xs font-bold text-[#1f241d]">{title}</span>
        <InkStroke className="h-1.5 w-12 text-[#4a6741]" />
      </div>
      {children}
    </div>
  );
}
