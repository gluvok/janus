import { Building02Icon, UserEdit01Icon } from "@hugeicons/core-free-icons";
import { entryCreator, type Entry } from "@/lib/schemas/entries";
import { ReceiptDetailsFrame } from "./details-frame";
import { ReceiptRolePill } from "./role-pill";
import { ReceiptColumn, ReceiptFieldLabel } from "./section";
import { EntryWeightColumn } from "./weights";

export function EntryReceiptDetails({ entry }: { entry: Entry }) {
  const creator = entryCreator(entry);

  return (
    <>
      <ReceiptDetailsFrame vehicleNumber={entry.vehicle_number}>
        <ReceiptColumn position="middle">
          <ReceiptFieldLabel icon={Building02Icon}>Scale Center</ReceiptFieldLabel>
          <span className="text-xs font-semibold text-paper-ink truncate">
            <span className="font-mono tabular-nums text-paper-muted">#{entry.center_id}</span>{" "}
            {entry.center_name}
          </span>
        </ReceiptColumn>

        <EntryWeightColumn weight={entry.weight} type={entry.type} />
      </ReceiptDetailsFrame>

      {creator && (
        <div className="flex items-center justify-between gap-2 py-1.5 min-w-0">
          <ReceiptFieldLabel icon={UserEdit01Icon}>Recorded By</ReceiptFieldLabel>
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-mono text-2xs tabular-nums text-paper-muted shrink-0">
              #{creator.id}
            </span>
            <span className="text-xs font-semibold text-paper-ink truncate">{creator.name}</span>
            <span className="font-mono text-2xs text-paper-muted truncate">
              @{creator.username}
            </span>
            <ReceiptRolePill role={creator.role} />
          </div>
        </div>
      )}
    </>
  );
}
