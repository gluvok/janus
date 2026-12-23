import { Building02Icon, Clock01Icon } from "@hugeicons/core-free-icons";
import { appIcons } from "@/lib/icons";
import { DIRECTION_META } from "@/lib/record-types";
import { formatDateTime } from "@/lib/utils";
import type { Weighment } from "@/lib/schemas/weighments";
import { weighmentCreator, weighmentSide, type Direction } from "@/lib/schemas/weighments/sides";
import { CreatorAttribution } from "./creator-attribution";
import { ReceiptDetailsFrame } from "./details-frame";
import { DIRECTION_HEX, ReceiptColumn, ReceiptFieldLabel, ReceiptIcon } from "./section";

function ScaleLocationColumn({
  weighment,
  direction,
}: {
  weighment: Weighment;
  direction: Direction;
}) {
  const { time, center } = weighmentSide(weighment, direction);
  const creator = weighmentCreator(weighment, direction);
  const { icon, label } = DIRECTION_META[direction];

  return (
    <ReceiptColumn position={direction === "out" ? "last" : "middle"}>
      <ReceiptFieldLabel icon={icon} color={DIRECTION_HEX[direction]}>
        Scale {label}
      </ReceiptFieldLabel>
      <div className="flex flex-col gap-0.5 min-w-0">
        <span className="flex items-center gap-1 font-mono text-xs font-bold text-paper-ink tabular-nums">
          <ReceiptIcon icon={Clock01Icon} />
          {formatDateTime(time)}
        </span>
        <span className="flex items-center gap-1 text-2xs text-paper-muted min-w-0">
          <ReceiptIcon icon={Building02Icon} />
          <span className="truncate">
            #{center.id} {center.name}
          </span>
        </span>
      </div>
      {creator && <CreatorAttribution creator={creator} withDivider />}
    </ReceiptColumn>
  );
}

export function ReceiptTransitDetails({ weighment }: { weighment: Weighment }) {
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
