import { EntryTypeBadge, WeighmentTypeBadge } from "@/components/badges/weighment-type-badge";
import { HugeiconsIcon } from "@hugeicons/react";
import { Building02Icon } from "@hugeicons/core-free-icons";
import { IdName, WeighmentWeights } from "@/components/record-details";
import { appIcons } from "@/lib/icons";
import {
  NO_PLATE_DETECTED,
  type AutomaticEntry,
  type EntryType,
  type ManualEntry,
} from "@/lib/schemas/entries";
import { formatNumber } from "@/lib/utils";

function PairedEntryCard({
  label,
  type,
  entryId,
  vehicleNumber,
  weight,
  center,
}: {
  label: string;
  type: EntryType;
  entryId: number;
  vehicleNumber: string;
  weight: number;
  center: { id: number; name: string };
}) {
  return (
    <section className="flex min-w-0 flex-col gap-1.5 rounded-lg border border-border/75 bg-card p-3">
      <header className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-2xs text-muted-foreground">
          <HugeiconsIcon icon={appIcons.entries} className="size-3 shrink-0" />
          <span>
            {label} <span className="font-mono">#{entryId}</span>
          </span>
        </span>
        <EntryTypeBadge type={type} />
      </header>
      <p className="font-mono text-xs font-semibold text-foreground">{vehicleNumber}</p>
      <p className="flex items-baseline gap-1">
        <span className="font-mono text-base font-semibold tabular-nums text-foreground">
          {formatNumber(weight)}
        </span>
        <span className="text-2xs text-muted-foreground">kg</span>
      </p>
      <p className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-foreground">
        <HugeiconsIcon icon={Building02Icon} className="size-3.5 shrink-0 text-muted-foreground" />
        <span className="truncate">
          <IdName id={center.id} name={center.name} />
        </span>
      </p>
    </section>
  );
}

/**
 * How an entry is paired: this entry and its partner side by side, then the weighment they
 * form with its weights. Shows a short note instead when the entry isn't paired. A split
 * weighment (opened from the weighments list) shows the pair it held, not a current pairing.
 */
export function EntryPairing({ entry }: { entry: AutomaticEntry | ManualEntry }) {
  const { weighment } = entry;

  if (weighment === null) {
    return (
      <p className="rounded-lg border border-dashed border-border/75 bg-muted/20 p-3 text-2xs text-muted-foreground">
        {entry.type === "void"
          ? "This entry is void and can't be paired."
          : entry.vehicle_number === NO_PLATE_DETECTED
            ? "Not paired yet. Assign a valid vehicle plate to allow weighment pairing."
            : "Not paired yet. It becomes part of a weighment when the vehicle's next reading arrives."}
      </p>
    );
  }

  // The paired entry is the other half of the weighment: an in entry pairs with an out entry.
  const pairedType: EntryType = entry.type === "void" ? "void" : entry.type === "in" ? "out" : "in";
  const isSplit = weighment.type === "split";

  return (
    <div className="flex flex-col gap-2">
      {isSplit && (
        <p className="rounded-lg border border-dashed border-border/75 bg-muted/20 p-3 text-2xs text-muted-foreground">
          Weighment #{weighment.id} was split by a plate correction. These are the entries it held;
          open the entry from the Entries page to see how it is paired now.
        </p>
      )}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <PairedEntryCard
          label="This entry"
          type={entry.type}
          entryId={entry.id}
          vehicleNumber={entry.vehicle_number}
          weight={entry.weight}
          center={{ id: entry.center_id, name: entry.center_name }}
        />
        {/* The entry views fill every linked_entry_* column whenever the entry has a weighment. */}
        <PairedEntryCard
          label={isSplit ? "Former partner" : "Paired entry"}
          type={pairedType}
          entryId={entry.linked_entry_id!}
          vehicleNumber={entry.linked_entry_vehicle_number!}
          weight={entry.linked_entry_weight!}
          center={{ id: entry.linked_entry_center_id!, name: entry.linked_entry_center_name! }}
        />
      </div>
      <div className="flex flex-col gap-2 rounded-lg border border-border/75 bg-card p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-medium text-foreground">
            <HugeiconsIcon
              icon={appIcons.weighments}
              className="size-3.5 shrink-0 text-muted-foreground"
            />
            <span>
              Weighment <span className="font-mono">#{weighment.id}</span>
            </span>
          </span>
          <WeighmentTypeBadge type={weighment.type} />
        </div>
        <WeighmentWeights weighment={weighment} />
      </div>
    </div>
  );
}
