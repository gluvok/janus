import type * as React from "react";
import { appIcons, type AppIcon } from "@/lib/icons";
import { ReceiptIcon, ReceiptSection } from "./section";

/** The slip's details band: the vehicle number on the left, then the record's own columns. */
export function ReceiptDetailsFrame({
  title,
  icon,
  vehicleNumber,
  referenceLabel,
  children,
}: {
  title: string;
  icon: AppIcon;
  vehicleNumber: string;
  referenceLabel: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <ReceiptSection title={title} icon={icon}>
      <div className="grid grid-cols-12 divide-x divide-[#dfddd2] items-start">
        <div className="col-span-4 pr-4 flex flex-col gap-1 min-w-0">
          <span className="flex items-center gap-1 font-heading text-2xs text-[#5f6558] font-semibold">
            <ReceiptIcon icon={appIcons.weighments} />
            Vehicle No.
          </span>
          <span className="font-mono text-lg font-bold text-[#1f241d] tracking-wider truncate">
            {vehicleNumber}
          </span>
          <span className="font-mono text-2xs text-[#5f6558] tabular-nums">{referenceLabel}</span>
        </div>
        {children}
      </div>
    </ReceiptSection>
  );
}
