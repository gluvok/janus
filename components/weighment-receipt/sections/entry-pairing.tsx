import { Building02Icon, Clock01Icon, ScaleIcon } from "@hugeicons/core-free-icons";
import { appIcons } from "@/lib/icons";
import { DIRECTION_META } from "@/lib/record-types";
import { formatDateTime, formatNumber } from "@/lib/utils";
import { NO_PLATE_DETECTED } from "@/lib/schemas/entries";
import { partnerDirection, weighmentSide } from "@/lib/schemas/weighments/sides";
import type { EntryReceiptData } from "../types";
import { DIRECTION_HEX, ReceiptDirectionBadge } from "./badges";
import { ReceiptIcon, ReceiptSection } from "./section";

const LABEL = "flex items-center gap-1 font-heading text-2xs text-[#5f6558] font-semibold";

/** The weighment this entry belongs to: its partner entry and the resulting net weight. */
export function EntryReceiptPairing({ entry }: { entry: EntryReceiptData }) {
  const { weighment } = entry;

  if (weighment === null) {
    return (
      <ReceiptSection title="Weighment" icon={appIcons.weighments}>
        <span className="text-2xs text-[#5f6558]">
          {entry.vehicle_number === NO_PLATE_DETECTED
            ? "Not paired. A valid vehicle plate is needed before this entry can join a weighment."
            : "Not paired yet. It joins a weighment when the vehicle's next reading arrives."}
        </span>
      </ReceiptSection>
    );
  }

  const pairedDirection = partnerDirection(weighment, entry.id);
  const paired = weighmentSide(weighment, pairedDirection);
  const pairedMeta = DIRECTION_META[pairedDirection];
  const pairedHex = DIRECTION_HEX[pairedDirection];

  return (
    <ReceiptSection title="Weighment" icon={appIcons.weighments}>
      <div className="grid grid-cols-12 divide-x divide-[#dfddd2] items-start">
        <div className="col-span-4 pr-4 flex flex-col gap-1 min-w-0">
          <span className={LABEL}>
            <ReceiptIcon icon={appIcons.weighments} />
            Weighment
          </span>
          <span className="font-mono text-lg font-bold text-[#1f241d]">#{weighment.id}</span>
          <span className="flex">
            <ReceiptDirectionBadge type={weighment.type} />
          </span>
        </div>

        <div className="col-span-4 px-4 flex flex-col gap-1 min-w-0">
          <span
            className="flex items-center gap-1 font-heading text-2xs font-semibold"
            style={{ color: pairedHex }}
          >
            <ReceiptIcon icon={pairedMeta.icon} color={pairedHex} />
            Paired {pairedMeta.label} Entry
          </span>
          <span className="flex items-baseline gap-1.5 font-mono text-xs font-bold text-[#1f241d]">
            #{paired.entryId}
            <span className="font-semibold text-[#5f6558]">{formatNumber(paired.weight)} kg</span>
          </span>
          <span className="flex items-center gap-1 text-2xs text-[#5f6558] min-w-0">
            <ReceiptIcon icon={Building02Icon} />
            <span className="truncate">
              #{paired.center.id} {paired.center.name}
            </span>
          </span>
          <span className="flex items-center gap-1 font-mono text-2xs text-[#5f6558]">
            <ReceiptIcon icon={Clock01Icon} />
            {formatDateTime(paired.time)}
          </span>
        </div>

        <div className="col-span-4 pl-4 flex flex-col gap-1 min-w-0">
          <span className="flex items-center gap-1 font-heading text-2xs text-[#4a6741] font-bold">
            <ReceiptIcon icon={ScaleIcon} color="#4a6741" />
            Net Weight
          </span>
          <div className="flex items-baseline gap-1">
            <span className="font-mono text-lg font-bold text-[#4a6741]">
              {formatNumber(weighment.net)}
            </span>
            <span className="text-2xs font-semibold text-[#4a6741]/85">kg</span>
          </div>
          <span className="text-2xs text-[#5f6558]">
            Gross {formatNumber(weighment.gross)} &minus; Tare {formatNumber(weighment.tare)} kg
          </span>
        </div>
      </div>
    </ReceiptSection>
  );
}
