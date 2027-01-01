import { Building02Icon, Clock01Icon } from "@hugeicons/core-free-icons";
import { appIcons } from "@/lib/icons";
import { DIRECTION_META } from "@/lib/record-types";
import { formatDateTime, formatNumber } from "@/lib/utils";
import { NO_PLATE_DETECTED, type Entry } from "@/lib/schemas/entries";
import { partnerDirection, weighmentSide } from "@/lib/schemas/weighments/sides";
import { ReceiptDirectionBadge } from "./badges";
import {
  DIRECTION_HEX,
  ReceiptColumn,
  ReceiptColumns,
  ReceiptFieldLabel,
  ReceiptIcon,
} from "./section";
import { ReceiptNetWeight } from "./weights";

/** The weighment this entry belongs to: its partner entry and the resulting net weight. */
export function EntryReceiptPairing({ entry }: { entry: Entry }) {
  const { weighment } = entry;

  if (weighment === null) {
    return (
      <div className="py-1.5 text-2xs text-paper-muted">
        {entry.vehicle_number === NO_PLATE_DETECTED
          ? "Not paired. A valid vehicle plate is needed before this entry can join a weighment."
          : "Not paired. An entry pairs only with the vehicle’s reading just before or after it, if the two weights differ, and within the factory’s pairing wait if it has one."}
      </div>
    );
  }

  const pairedDirection = partnerDirection(weighment, entry.id);
  const paired = weighmentSide(weighment, pairedDirection);
  const pairedMeta = DIRECTION_META[pairedDirection];

  return (
    <div className="py-2.5">
      <ReceiptColumns>
        <ReceiptColumn position="first">
          <ReceiptFieldLabel icon={appIcons.weighments}>Weighment</ReceiptFieldLabel>
          <div className="flex items-center gap-2">
            <span className="font-mono text-base font-bold leading-snug text-paper-ink">
              #{weighment.id}
            </span>
            <ReceiptDirectionBadge type={weighment.type} />
          </div>
        </ReceiptColumn>

        <ReceiptColumn position="middle">
          <ReceiptFieldLabel icon={pairedMeta.icon} color={DIRECTION_HEX[pairedDirection]}>
            Paired {pairedMeta.label} Entry
          </ReceiptFieldLabel>
          <span className="flex items-baseline gap-1.5 font-mono text-xs font-bold text-paper-ink">
            #{paired.entryId}
            <span className="font-semibold text-paper-muted">
              {formatNumber(paired.weight)}
              {"\u00A0"}kg
            </span>
          </span>
          <span className="flex items-center gap-1 text-2xs text-paper-muted min-w-0">
            <ReceiptIcon icon={Building02Icon} />
            <span className="truncate">
              <span className="font-mono">#{paired.center.id}</span> {paired.center.name}
            </span>
          </span>
          <span className="flex items-center gap-1 font-mono text-2xs text-paper-muted">
            <ReceiptIcon icon={Clock01Icon} />
            {formatDateTime(paired.time)}
          </span>
        </ReceiptColumn>

        <ReceiptNetWeight weighment={weighment} variant="compact" />
      </ReceiptColumns>
    </div>
  );
}
