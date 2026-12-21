import { Building02Icon, Clock01Icon } from "@hugeicons/core-free-icons";
import { appIcons } from "@/lib/icons";
import { DIRECTION_META } from "@/lib/record-types";
import { cn, formatDateTime } from "@/lib/utils";
import { weighmentCreator, weighmentSide, type Direction } from "@/lib/schemas/weighments/sides";
import type { WeighmentReceiptData } from "../types";
import { DIRECTION_HEX } from "./badges";
import { CreatorAttribution } from "./creator-attribution";
import { ReceiptDetailsFrame } from "./details-frame";
import { ReceiptIcon } from "./section";

function ScaleLocationColumn({
  weighment,
  direction,
}: {
  weighment: WeighmentReceiptData;
  direction: Direction;
}) {
  const { time, center } = weighmentSide(weighment, direction);
  const creator = weighmentCreator(weighment, direction);
  const accentColor = DIRECTION_HEX[direction];

  return (
    <div
      className={cn(
        "col-span-4 flex flex-col gap-1 min-w-0",
        direction === "out" ? "pl-4" : "px-4",
      )}
    >
      <div className="flex items-center gap-1">
        <ReceiptIcon icon={DIRECTION_META[direction].icon} color={accentColor} />
        <span className="font-heading text-2xs font-semibold" style={{ color: accentColor }}>
          Scale {DIRECTION_META[direction].label}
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
            #{center.id} {center.name}
          </span>
        </span>
      </div>
      {creator && <CreatorAttribution creator={creator} withDivider />}
    </div>
  );
}

export function ReceiptTransitDetails({ weighment }: { weighment: WeighmentReceiptData }) {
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
      <ScaleLocationColumn weighment={weighment} direction="in" />
      <ScaleLocationColumn weighment={weighment} direction="out" />
    </ReceiptDetailsFrame>
  );
}
