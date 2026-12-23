import type * as React from "react";
import { Calendar01Icon } from "@hugeicons/core-free-icons";
import { formatDateTime } from "@/lib/utils";
import type { Factory } from "@/lib/schemas/factory";
import { ReceiptBranding } from "./branding";
import { ReceiptIcon } from "./section";

interface ReceiptHeaderProps {
  factory: Factory;
  /** Kind of document, shown in the title band, e.g. "Weighment Slip". */
  documentTitle: string;
  titleLabel: string;
  createdAt: string;
  badges: React.ReactNode;
}

export function ReceiptHeader({
  factory,
  documentTitle,
  titleLabel,
  createdAt,
  badges,
}: ReceiptHeaderProps) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-4">
        <ReceiptBranding factoryName={factory.name} />

        <div className="flex flex-col items-end text-right shrink-0 gap-1.5">
          {badges}
          <span className="flex items-center gap-1 text-2xs font-mono text-paper-muted tabular-nums">
            <ReceiptIcon icon={Calendar01Icon} />
            Recorded: {formatDateTime(createdAt)}
          </span>
        </div>
      </div>

      <div className="flex items-end justify-between gap-4">
        <span className="font-heading text-lg leading-tight font-bold tracking-tight text-paper-ink">
          {documentTitle}
        </span>
        <span className="font-mono text-sm font-bold text-paper-green tabular-nums">
          {titleLabel}
        </span>
      </div>
    </div>
  );
}
