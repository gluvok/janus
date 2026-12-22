import type * as React from "react";
import { appIcons, type AppIcon } from "@/lib/icons";
import { ReceiptColumn, ReceiptColumns, ReceiptFieldLabel, ReceiptSection } from "./section";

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
      <ReceiptColumns>
        <ReceiptColumn position="first">
          <ReceiptFieldLabel icon={appIcons.weighments}>Vehicle No.</ReceiptFieldLabel>
          <span className="font-mono text-lg font-bold text-[#1f241d] tracking-wider truncate">
            {vehicleNumber}
          </span>
          <span className="font-mono text-2xs text-[#5f6558] tabular-nums">{referenceLabel}</span>
        </ReceiptColumn>
        {children}
      </ReceiptColumns>
    </ReceiptSection>
  );
}
