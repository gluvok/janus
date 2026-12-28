import type * as React from "react";
import { Calendar01Icon } from "@hugeicons/core-free-icons";
import { formatDateTime } from "@/lib/utils";
import type { Factory } from "@/lib/schemas/factory";
import { ReceiptBranding } from "./branding";
import { ReceiptIcon } from "./section";

interface ReceiptHeaderProps {
  factory: Factory;
  /** Kind of document, e.g. "Weighment Slip". */
  documentTitle: string;
  titleLabel: string;
  createdAt: string;
  badges: React.ReactNode;
}

/** Single-row compact slip header matching the branding palette without extra vertical chrome. */
export function ReceiptHeader({
  factory,
  documentTitle,
  titleLabel,
  createdAt,
  badges,
}: ReceiptHeaderProps) {
  return (
    <div className="flex items-center justify-between gap-4">
      <ReceiptBranding factoryName={factory.name} size="header" />

      <div className="flex flex-col items-end text-right shrink-0 gap-1">
        <div className="flex items-center gap-2">
          <span className="font-heading text-sm leading-tight font-bold tracking-tight text-paper-ink">
            {documentTitle}
          </span>
          <span className="font-mono text-sm leading-tight font-bold text-paper-green tabular-nums">
            {titleLabel}
          </span>
          {badges}
        </div>
        <span className="flex items-center gap-1 text-2xs font-mono text-paper-muted tabular-nums">
          <ReceiptIcon icon={Calendar01Icon} />
          Recorded: {formatDateTime(createdAt)}
        </span>
      </div>
    </div>
  );
}
