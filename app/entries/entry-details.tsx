import type { ReactNode } from "react";
import { Building02Icon, UserEdit01Icon } from "@hugeicons/core-free-icons";
import { EntryTypeBadge, WeighmentTypeBadge } from "@/components/weighment-type-badge";
import {
  DetailLine,
  DetailsHeadline,
  DetailsSectionTitle,
  DetailsTimestamps,
  IdName,
  PhotoStrip,
  PlateEditedNote,
  StatTile,
} from "@/components/record-details";
import { isAutomaticEntryEdited } from "@/lib/rbac";
import type { EntityMode } from "@/stores/use-mode-store";
import type { AutomaticEntry, EntryType, ManualEntry } from "./types";

const formatKg = (value: number) => Number(value).toLocaleString();

function PairedEntryCard({
  label,
  type,
  entryId,
  weight,
  centerName,
}: {
  label: string;
  type: EntryType;
  entryId: number;
  weight: number | null;
  centerName: string | null;
}) {
  return (
    <section className="flex min-w-0 flex-col gap-1.5 rounded-lg border border-border/75 bg-card p-3">
      <header className="flex items-center justify-between gap-2">
        <span className="text-2xs text-muted-foreground">{label}</span>
        <EntryTypeBadge type={type} />
      </header>
      <p className="flex items-baseline gap-1">
        <span className="font-mono text-base font-semibold tabular-nums text-foreground">
          {weight === null ? "—" : formatKg(weight)}
        </span>
        <span className="text-2xs text-muted-foreground">kg</span>
      </p>
      <p className="text-2xs text-muted-foreground">
        <span className="font-mono">Entry #{entryId}</span>
        {centerName && <span className="block truncate text-foreground">{centerName}</span>}
      </p>
    </section>
  );
}

export function EntryDetails({
  entry,
  mode,
  printAction,
}: {
  entry: AutomaticEntry | ManualEntry;
  mode: EntityMode;
  printAction?: ReactNode;
}) {
  const isPaired = entry.weighment_id !== null && entry.linked_entry_id !== null;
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
    <div className="flex flex-col gap-4">
      <DetailsHeadline mono badge={<EntryTypeBadge type={entry.type} />} action={printAction}>
        {entry.vehicle_number}
      </DetailsHeadline>

      {mode === "automatic" && isAutomaticEntryEdited(entry) && <PlateEditedNote />}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <StatTile label="Weight" value={formatKg(entry.weight)} unit="kg" emphasis />
        <div className="flex flex-col justify-center gap-2 rounded-lg border border-border/75 bg-muted/30 px-3 py-2">
          <DetailLine icon={Building02Icon} label="Center">
            <IdName id={entry.center_id} name={entry.center_name} />
          </DetailLine>
          {"creator_id" in entry && (
            <DetailLine icon={UserEdit01Icon} label="Created by">
              <IdName id={entry.creator_id} name={entry.creator_name} />
            </DetailLine>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <DetailsSectionTitle>Pairing</DetailsSectionTitle>
        {isPaired ? (
          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <PairedEntryCard
                label="This entry"
                type={entry.type}
                entryId={entry.id}
                weight={entry.weight}
                centerName={entry.center_name}
              />
              <PairedEntryCard
                label="Paired entry"
                type={pairedType}
                entryId={entry.linked_entry_id!}
                weight={entry.linked_entry_weight}
                centerName={entry.linked_entry_center_name}
              />
            </div>
            <div className="flex flex-col gap-2 rounded-lg border border-border/75 bg-card p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-foreground">
                  Weighment #{entry.weighment_id}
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
        ) : (
          <p className="rounded-lg border border-dashed border-border/75 bg-muted/20 p-3 text-2xs text-muted-foreground">
            {entry.type === "void"
              ? "This entry is void and can't be paired."
              : "Not paired yet. It becomes part of a weighment when the vehicle's next reading arrives."}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <DetailsSectionTitle>Photos</DetailsSectionTitle>
        <PhotoStrip photos={(entry.images ?? []).map((url) => ({ url }))} />
      </div>

      <DetailsTimestamps
        createdAt={entry.created_at}
        updatedAt={entry.updated_at}
        createdLabel="Recorded"
      />
    </div>
  );
}
