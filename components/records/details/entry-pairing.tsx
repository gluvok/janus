import type * as React from "react";
import { EntryTypeBadge, WeighmentTypeBadge } from "@/components/badges/weighment-type-badge";
import { HugeiconsIcon } from "@hugeicons/react";
import { Building02Icon } from "@hugeicons/core-free-icons";
import { IdName, WeighmentWeights } from "@/components/record-details";
import { VehicleNumberCell } from "@/components/records/columns/cells";
import { appIcons } from "@/lib/icons";
import { NO_PLATE_DETECTED, type Entry, type EntryType } from "@/lib/schemas/entries";
import { partnerDirection, weighmentSide } from "@/lib/schemas/weighments/sides";
import { KgValue } from "./kg-value";

function PairingNote({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-lg border border-dashed border-border/75 bg-muted/20 p-3 text-2xs text-muted-foreground">
      {children}
    </p>
  );
}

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
          <HugeiconsIcon icon={appIcons.entries} className="size-3 shrink-0" aria-hidden="true" />
          <span>
            {label} <span className="font-mono">#{entryId}</span>
          </span>
        </span>
        <EntryTypeBadge type={type} />
      </header>
      <VehicleNumberCell value={vehicleNumber} />
      <KgValue value={weight} />
      <p className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-foreground">
        <HugeiconsIcon
          icon={Building02Icon}
          className="size-3.5 shrink-0 text-muted-foreground"
          aria-hidden="true"
        />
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
export function EntryPairing({ entry }: { entry: Entry }) {
  const { weighment } = entry;

  if (weighment === null) {
    return (
      <PairingNote>
        {entry.type === "void"
          ? "This entry is void and can’t be paired."
          : entry.vehicle_number === NO_PLATE_DETECTED
            ? "Not paired yet. Assign a valid vehicle plate to allow weighment pairing."
            : "Not paired. An entry pairs only with the vehicle’s reading just before or after it, if the two weights differ, and within the factory’s pairing wait if it has one."}
      </PairingNote>
    );
  }

  const partnerSide = partnerDirection(weighment, entry.id);
  const partner = weighmentSide(weighment, partnerSide);
  const isSplit = weighment.type === "split";

  return (
    <div className="flex flex-col gap-2">
      {isSplit ? (
        <PairingNote>
          Weighment #{weighment.id} was split by a plate correction. These are the entries it held;
          open the entry from the Entries page to see how it is paired now.
        </PairingNote>
      ) : null}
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
          label={isSplit ? "Former partner" : "Paired entry"}
          type={entry.type === "void" ? "void" : partnerSide}
          entryId={partner.entryId}
          // Paired entries share a plate; a split weighment shows the one it had when split.
          vehicleNumber={weighment.vehicle_number}
          weight={partner.weight}
          center={partner.center}
        />
      </div>
      <div className="flex flex-col gap-2 rounded-lg border border-border/75 bg-card p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-medium text-foreground">
            <HugeiconsIcon
              icon={appIcons.weighments}
              className="size-3.5 shrink-0 text-muted-foreground"
              aria-hidden="true"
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
