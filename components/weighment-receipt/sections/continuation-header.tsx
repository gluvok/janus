import type { Factory } from "@/lib/schemas/factory";
import { ReceiptBranding } from "./branding";

/** The slim header on every page after the first, which only carries photos. */
interface ReceiptContinuationHeaderProps {
  id: number;
  idPrefix?: string;
  vehicleNumber: string;
  factory: Factory;
  subtitle?: string;
}

export function ReceiptContinuationHeader({
  id,
  idPrefix = "Slip",
  vehicleNumber,
  factory,
  subtitle = "Transit Photos (Cont.)",
}: ReceiptContinuationHeaderProps) {
  return (
    <div className="flex items-center justify-between border-b border-[#dfddd2] pb-3">
      <div className="flex items-center gap-2 min-w-0">
        <ReceiptBranding factoryName={factory.name} compact />
        <span className="text-2xs font-heading font-medium text-[#5f6558] shrink-0 flex items-center gap-1.5">
          <span className="text-[#c8c5b8]">&bull;</span>
          <span>{subtitle}</span>
        </span>
      </div>
      <div className="flex items-center gap-2 text-right shrink-0">
        <span className="font-mono text-2xs font-semibold text-[#1f241d] tabular-nums">
          {idPrefix} #{id}
        </span>
        <span className="font-mono text-2xs font-semibold text-[#1f241d] bg-[#fcfbf8] border border-[#dfddd2] px-2 py-0.5 rounded-md">
          {vehicleNumber}
        </span>
      </div>
    </div>
  );
}
