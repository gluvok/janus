import {
  ArrowDownRight01Icon,
  ArrowUpRight01Icon,
  Building02Icon,
  Clock01Icon,
} from "@hugeicons/core-free-icons";
import { appIcons, type AppIcon } from "@/lib/icons";
import { cn, formatDateTime } from "@/lib/utils";
import { isManualWeighment } from "@/lib/schemas/weighments";
import type { WeighmentReceiptData } from "../types";
import { CreatorAttribution, weighmentCreator, type CreatorMeta } from "./creator-attribution";
import { ReceiptDetailsFrame } from "./details-frame";
import { ReceiptIcon } from "./section";

function ScaleLocationColumn({
  label,
  icon,
  accentColor,
  time,
  centerId,
  centerName,
  creator,
  isLast = false,
}: {
  label: string;
  icon: AppIcon;
  /** Hex, because slip icons need a literal colour; the label text uses it too. */
  accentColor: string;
  time: string;
  centerId: number;
  centerName: string;
  creator?: CreatorMeta;
  isLast?: boolean;
}) {
  return (
    <div className={cn("col-span-4 flex flex-col gap-1 min-w-0", isLast ? "pl-4" : "px-4")}>
      <div className="flex items-center gap-1">
        <ReceiptIcon icon={icon} color={accentColor} />
        <span className="font-heading text-2xs font-semibold" style={{ color: accentColor }}>
          {label}
        </span>
      </div>
      <div className="flex flex-col gap-0.5 min-w-0">
        <span className="flex items-center gap-1 font-mono text-xs font-bold text-[#1f241d] tabular-nums">
          <ReceiptIcon icon={Clock01Icon} />
          {formatDateTime(time)}
        </span>
        <span className="flex items-center gap-1 text-2xs text-[#5f6558] min-w-0">
          <ReceiptIcon icon={Building02Icon} />
          <span className="truncate">
            #{centerId} {centerName}
          </span>
        </span>
      </div>
      {creator && <CreatorAttribution creator={creator} withDivider />}
    </div>
  );
}

export function ReceiptTransitDetails({ weighment }: { weighment: WeighmentReceiptData }) {
  const isManual = isManualWeighment(weighment);
  const inCreator = isManual ? weighmentCreator(weighment, "in") : undefined;
  const outCreator = isManual ? weighmentCreator(weighment, "out") : undefined;

  return (
    <ReceiptDetailsFrame
      title="Vehicle and Transit"
      icon={appIcons.weighments}
      vehicleNumber={weighment.vehicle_number}
      referenceLabel={
        <>
          Entries #{weighment.in_entry_id} &rarr; #{weighment.out_entry_id}
        </>
      }
    >
      <ScaleLocationColumn
        label="Scale In"
        icon={ArrowDownRight01Icon}
        accentColor="#4a6741"
        time={weighment.in_time}
        centerId={weighment.in_center_id}
        centerName={weighment.in_center_name}
        creator={inCreator}
      />

      <ScaleLocationColumn
        label="Scale Out"
        icon={ArrowUpRight01Icon}
        accentColor="#9c4a2d"
        time={weighment.out_time}
        centerId={weighment.out_center_id}
        centerName={weighment.out_center_name}
        creator={outCreator}
        isLast
      />
    </ReceiptDetailsFrame>
  );
}
