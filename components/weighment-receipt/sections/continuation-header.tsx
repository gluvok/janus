import { PlateText } from "@/components/records/plate/plate-text";
import type { Factory } from "@/lib/schemas/factory";
import { ReceiptBranding } from "./branding";

interface ReceiptContinuationHeaderProps {
  id: number;
  idPrefix: string;
  vehicleNumber: string;
  factory: Factory;
  subtitle: string;
}

/** The slim header on every page after the first, which only carries photos. */
export function ReceiptContinuationHeader({
  id,
  idPrefix,
  vehicleNumber,
  factory,
  subtitle,
}: ReceiptContinuationHeaderProps) {
  return (
    <div className="flex items-center justify-between border-b border-paper-line pb-3">
      <div className="flex items-center gap-2 min-w-0">
        <ReceiptBranding factoryName={factory.name} compact />
        <span className="text-2xs font-heading font-medium text-paper-muted shrink-0 flex items-center gap-1.5">
          <span className="text-paper-dot">&bull;</span>
          <span>{subtitle}</span>
        </span>
      </div>
      <div className="flex items-center gap-2 text-right shrink-0">
        <span className="font-mono text-2xs font-semibold text-paper-ink tabular-nums">
          {idPrefix} #{id}
        </span>
        <span className="font-mono text-2xs font-semibold text-paper-ink bg-paper border border-paper-line px-2 py-0.5 rounded-md">
          <PlateText plate={vehicleNumber} iconColor="#1f241d" />
        </span>
      </div>
    </div>
  );
}
