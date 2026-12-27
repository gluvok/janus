import type * as React from "react";
import { appIcons } from "@/lib/icons";
import { PlateText } from "@/components/records/plate/plate-text";
import { ReceiptColumn, ReceiptColumns, ReceiptFieldLabel } from "./section";

/** The slip's details row: the vehicle number on the left, then the record's own columns. */
export function ReceiptDetailsFrame({
  vehicleNumber,
  referenceLabel,
  children,
}: {
  vehicleNumber: string;
  referenceLabel?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="py-2.5">
      <ReceiptColumns>
        <ReceiptColumn position="first">
          <ReceiptFieldLabel icon={appIcons.weighments}>Vehicle No.</ReceiptFieldLabel>
          <span className="font-mono text-base font-bold leading-snug text-paper-ink tracking-wider truncate">
            <PlateText
              plate={vehicleNumber}
              iconColor="#1f241d"
              unreadClassName="tracking-normal"
            />
          </span>
          {referenceLabel && (
            <span className="font-mono text-2xs text-paper-muted tabular-nums">
              {referenceLabel}
            </span>
          )}
        </ReceiptColumn>
        {children}
      </ReceiptColumns>
    </div>
  );
}
