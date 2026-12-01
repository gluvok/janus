import { EntryTypeBadge, WeighmentTypeBadge } from "@/components/weighment-type-badge";
import { IdName, StatTile } from "@/components/record-details";
import {
  NO_PLATE_DETECTED,
  type AutomaticEntry,
  type EntryType,
  type ManualEntry,
} from "@/app/entries/types";

const formatKg = (value: number) => Number(value).toLocaleString();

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
  vehicleNumber: string | null;
  weight: number | null;
  center: { id: number | null; name: string | null };
}) {
  return (
    <section className="flex min-w-0 flex-col gap-1.5 rounded-lg border border-border/75 bg-card p-3">
      <header className="flex items-center justify-between gap-2">
        <span className="text-2xs text-muted-foreground">
          {label} <span className="font-mono">#{entryId}</span>
        </span>
        <EntryTypeBadge type={type} />
      </header>
      {vehicleNumber && (
        <p className="font-mono text-xs font-semibold text-foreground">{vehicleNumber}</p>
      )}
      <p className="flex items-baseline gap-1">
        <span className="font-mono text-base font-semibold tabular-nums text-foreground">
          {weight === null ? "—" : formatKg(weight)}
        </span>
        <span className="text-2xs text-muted-foreground">kg</span>
      </p>
      {center.name && (
        <p className="truncate text-xs font-medium text-foreground">
          {center.id !== null ? <IdName id={center.id} name={center.name} /> : center.name}
        </p>
      )}
    </section>
  );
}

/**
 * How an entry is paired: this entry and its partner side by side, then the weighment they
 * form with its weights. Shows a short note instead when the entry isn't paired.
 */
export function EntryPairing({ entry }: { entry: AutomaticEntry | ManualEntry }) {
  const isPaired = entry.weighment_id !== null && entry.linked_entry_id !== null;

  if (!isPaired) {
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
  const weights =
    entry.linked_entry_weight === null
      ? null
      : {
          gross: Math.max(entry.weight, entry.linked_entry_weight),
          tare: Math.min(entry.weight, entry.linked_entry_weight),
          net: Math.abs(entry.weight - entry.linked_entry_weight),
        };

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <PairedEntryCard
          label="This entry"
          type={entry.type}
          entryId={entry.id}
          vehicleNumber={entry.vehicle_number}
          weight={entry.weight}
          center={{ id: entry.center_id, name: entry.center_name }}
        />
        <PairedEntryCard
          label="Paired entry"
          type={pairedType}
          entryId={entry.linked_entry_id!}
          vehicleNumber={entry.linked_entry_vehicle_number}
          weight={entry.linked_entry_weight}
          center={{ id: entry.linked_entry_center_id, name: entry.linked_entry_center_name }}
        />
      </div>
      <div className="flex flex-col gap-2 rounded-lg border border-border/75 bg-card p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-foreground">
            Weighment <span className="font-mono">#{entry.weighment_id}</span>
          </span>
          {entry.weighment_type && <WeighmentTypeBadge type={entry.weighment_type} />}
        </div>
        {weights && (
          <div className="grid grid-cols-3 gap-2">
            <StatTile label="Net" value={formatKg(weights.net)} unit="kg" emphasis />
            <StatTile label="Gross" value={formatKg(weights.gross)} unit="kg" />
            <StatTile label="Tare" value={formatKg(weights.tare)} unit="kg" />
          </div>
        )}
      </div>
    </div>
  );
}
