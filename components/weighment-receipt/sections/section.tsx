import type * as React from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { InkStroke } from "@/components/app-shell/ink";
import { cn } from "@/lib/utils";
import type { AppIcon } from "@/lib/icons";

/**
 * An icon on the slip. The colour is a literal hex because html2canvas rasterises each SVG on
 * its own, where `currentColor` does not resolve to the surrounding text colour.
 */
export function ReceiptIcon({
  icon,
  color = "#5f6558",
  className,
}: {
  icon: AppIcon;
  color?: string;
  className?: string;
}) {
  return <HugeiconsIcon icon={icon} color={color} className={cn("size-3 shrink-0", className)} />;
}

/** Bordered block of the slip, titled with a short brush stroke. */
export function ReceiptSection({
  title,
  icon,
  children,
}: {
  title: string;
  icon?: AppIcon;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-[#cfccbf] bg-[#fcfbf8] p-4">
      <div className="flex flex-col gap-0.5">
        <span className="flex items-center gap-1.5 font-heading text-xs font-bold text-[#1f241d]">
          {icon && <ReceiptIcon icon={icon} color="#4a6741" className="size-3.5" />}
          {title}
        </span>
        <InkStroke className="h-1.5 w-12 text-[#4a6741]" />
      </div>
      {children}
    </div>
  );
}
