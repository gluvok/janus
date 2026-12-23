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
  ReceiptSection,
} from "./section";
import { ReceiptNetWeight } from "./weights";

/** The weighment this entry belongs to: its partner entry and the resulting net weight. */
export function EntryReceiptPairing({ entry }: { entry: Entry }) {
  const { weighment } = entry;

  if (weighment === null) {
    return (
      <ReceiptSection title="Weighment" icon={appIcons.weighments}>
        <span className="text-2xs text-paper-muted">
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

  return (
    <ReceiptSection title="Weighment" icon={appIcons.weighments}>
      <ReceiptColumns>
        <ReceiptColumn position="first">
          <ReceiptFieldLabel icon={appIcons.weighments}>Weighment</ReceiptFieldLabel>
          <span className="font-mono text-lg font-bold text-paper-ink">#{weighment.id}</span>
          <span className="flex">
            <ReceiptDirectionBadge type={weighment.type} />
          </span>
        </ReceiptColumn>

        <ReceiptColumn position="middle">
          <ReceiptFieldLabel icon={pairedMeta.icon} color={DIRECTION_HEX[pairedDirection]}>
            Paired {pairedMeta.label} Entry
          </ReceiptFieldLabel>
          <span className="flex items-baseline gap-1.5 font-mono text-xs font-bold text-paper-ink">
            #{paired.entryId}
            <span className="font-semibold text-paper-muted">{formatNumber(paired.weight)} kg</span>
          </span>
          <span className="flex items-center gap-1 text-2xs text-paper-muted min-w-0">
            <ReceiptIcon icon={Building02Icon} />
            <span className="truncate">
              #{paired.center.id} {paired.center.name}
            </span>
          </span>
          <span className="flex items-center gap-1 font-mono text-2xs text-paper-muted">
            <ReceiptIcon icon={Clock01Icon} />
            {formatDateTime(paired.time)}
          </span>
        </ReceiptColumn>

        <ReceiptNetWeight weighment={weighment} size="lg" />
      </ReceiptColumns>
    </ReceiptSection>
  );
}
