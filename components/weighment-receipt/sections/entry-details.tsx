import { Building02Icon, Clock01Icon, UserEdit01Icon } from "@hugeicons/core-free-icons";
import { appIcons } from "@/lib/icons";
import { cn, formatDateTime } from "@/lib/utils";
import { isManualEntry } from "@/lib/schemas/entries";
import type { EntryReceiptData } from "../types";
import { CreatorAttribution, type CreatorMeta } from "./creator-attribution";
import { ReceiptDetailsFrame } from "./details-frame";
import { ReceiptIcon } from "./section";

export function EntryReceiptDetails({ entry }: { entry: EntryReceiptData }) {
  const creator: CreatorMeta | undefined = isManualEntry(entry)
    ? {
        id: entry.creator_id,
        name: entry.creator_name,
        username: entry.creator_username,
        role: entry.creator_role,
      }
    : undefined;

  return (
    <ReceiptDetailsFrame
      title="Vehicle and Capture"
      icon={appIcons.entries}
      vehicleNumber={entry.vehicle_number}
      referenceLabel={`Entry #${entry.id}`}
    >
      <div
        className={cn(
          "flex flex-col gap-1 min-w-0",
          creator ? "col-span-4 px-4" : "col-span-8 pl-4",
        )}
      >
        <span className="flex items-center gap-1 font-heading text-2xs text-[#5f6558] font-semibold">
          <ReceiptIcon icon={Building02Icon} />
          Scale Center
        </span>
        <span className="text-xs font-semibold text-[#1f241d] truncate">
          <span className="font-mono text-[#5f6558]">#{entry.center_id}</span> {entry.center_name}
        </span>
        <span className="flex items-center gap-1 font-mono text-2xs text-[#5f6558] tabular-nums">
          <ReceiptIcon icon={Clock01Icon} />
          {formatDateTime(entry.created_at)}
        </span>
      </div>

      {creator && (
        <div className="col-span-4 pl-4 flex flex-col gap-1 min-w-0">
          <span className="flex items-center gap-1 font-heading text-2xs text-[#5f6558] font-semibold">
            <ReceiptIcon icon={UserEdit01Icon} />
            Recorded By
          </span>
          <CreatorAttribution creator={creator} />
        </div>
      )}
    </ReceiptDetailsFrame>
  );
}
