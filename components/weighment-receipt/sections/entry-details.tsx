import { Building02Icon, Clock01Icon, UserEdit01Icon } from "@hugeicons/core-free-icons";
import { appIcons } from "@/lib/icons";
import { formatDateTime } from "@/lib/utils";
import { entryCreator, type Entry } from "@/lib/schemas/entries";
import { recordLabel } from "@/lib/record-kind";
import { CreatorAttribution } from "./creator-attribution";
import { ReceiptDetailsFrame } from "./details-frame";
import { ReceiptColumn, ReceiptFieldLabel, ReceiptIcon } from "./section";

export function EntryReceiptDetails({ entry }: { entry: Entry }) {
  const creator = entryCreator(entry);

  return (
    <ReceiptDetailsFrame
      title="Vehicle and Capture"
      icon={appIcons.entries}
      vehicleNumber={entry.vehicle_number}
      referenceLabel={recordLabel("entry", entry.id)}
    >
      <ReceiptColumn position={creator ? "middle" : "last"} span={creator ? 4 : 8}>
        <ReceiptFieldLabel icon={Building02Icon}>Scale Center</ReceiptFieldLabel>
        <span className="text-xs font-semibold text-paper-ink truncate">
          <span className="font-mono text-paper-muted">#{entry.center_id}</span> {entry.center_name}
        </span>
        <span className="flex items-center gap-1 font-mono text-2xs text-paper-muted tabular-nums">
          <ReceiptIcon icon={Clock01Icon} />
          {formatDateTime(entry.created_at)}
        </span>
      </ReceiptColumn>

      {creator && (
        <ReceiptColumn position="last">
          <ReceiptFieldLabel icon={UserEdit01Icon}>Recorded By</ReceiptFieldLabel>
          <CreatorAttribution creator={creator} />
        </ReceiptColumn>
      )}
    </ReceiptDetailsFrame>
  );
}
