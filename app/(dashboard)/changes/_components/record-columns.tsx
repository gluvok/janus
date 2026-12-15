"use client";

import { createColumnHelper } from "@tanstack/react-table";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  DataTableColumnHeader,
  DetailsCellButton,
  type DataTableFeatures,
} from "@/components/data-table";
import { EntryDetails } from "@/components/records/details/entry-details";
import { WeighmentDetails } from "@/components/records/details/weighment-details";
import { ArrowRight02Icon, TruckIcon } from "@hugeicons/core-free-icons";
import { appIcons } from "@/lib/icons";
import type { Changes } from "@/lib/schemas/changes";
import { isManualEntry } from "@/lib/schemas/entries";
import { isManualWeighment, type Weighment } from "@/lib/schemas/weighments";

export const helper = createColumnHelper<DataTableFeatures, Changes>();

/** The changed entry, opening its details. */
export const entryColumn = helper.accessor((row) => row.entry_id, {
  id: "entry_id",
  header: ({ column }) => (
    <DataTableColumnHeader column={column} title="Entry" icon={appIcons.entries} />
  ),
  cell: ({ row }) => {
    const { entry } = row.original;
    return (
      <DetailsCellButton
        variant="pill"
        title={`Entry #${entry.id}`}
        icon={appIcons.entries}
        renderDetails={() => (
          <EntryDetails entry={entry} mode={isManualEntry(entry) ? "manual" : "automatic"} />
        )}
      >
        #{entry.id}
      </DetailsCellButton>
    );
  },
  meta: { title: "Entry", icon: appIcons.entries },
});

/** A weighment from a change row, opening its details from the embedded view row. */
function WeighmentPill({ weighment }: { weighment: Weighment }) {
  return (
    <DetailsCellButton
      variant="pill"
      title={`Weighment #${weighment.id}`}
      icon={appIcons.weighments}
      renderDetails={() => (
        <WeighmentDetails
          weighment={weighment}
          mode={isManualWeighment(weighment) ? "manual" : "automatic"}
        />
      )}
    >
      #{weighment.id}
    </DetailsCellButton>
  );
}

function OptionalWeighment({ weighment }: { weighment: Weighment | null }) {
  return weighment === null ? (
    <span className="text-2xs text-muted-foreground">Unlinked</span>
  ) : (
    <WeighmentPill weighment={weighment} />
  );
}

/**
 * The weighment the entry was in before the change and the one it is in after, both openable.
 * A void or plate correction of a weighment keeps it, so its rows show it once.
 */
export const weighmentColumn = helper.accessor((row) => row.weighment_id, {
  id: "weighment_id",
  header: ({ column }) => (
    <DataTableColumnHeader column={column} title="Weighment" icon={appIcons.weighments} />
  ),
  cell: ({ row }) => {
    const { weighment, new_weighment: newWeighment } = row.original;
    if (weighment?.id === newWeighment?.id) return <OptionalWeighment weighment={weighment} />;
    return (
      <span className="flex items-center gap-1 whitespace-nowrap">
        <OptionalWeighment weighment={weighment} />
        <HugeiconsIcon icon={ArrowRight02Icon} className="size-3 shrink-0 text-muted-foreground" />
        <OptionalWeighment weighment={newWeighment} />
      </span>
    );
  },
  meta: { title: "Weighment", icon: appIcons.weighments },
});

/** The weighment the entry is in after the change, on its own so it can be sorted and filtered. */
export const newWeighmentColumn = helper.accessor((row) => row.new_weighment_id, {
  id: "new_weighment_id",
  header: ({ column }) => (
    <DataTableColumnHeader column={column} title="New Weighment" icon={appIcons.weighments} />
  ),
  cell: ({ row }) => <OptionalWeighment weighment={row.original.new_weighment} />,
  meta: { title: "New Weighment", icon: appIcons.weighments },
});

export /**
 * A plate before or after a correction. Voids and splits don't change the plate, so their rows
 * show the entry's plate greyed out in both columns.
 */
function plateColumn(id: "old_vehicle_number" | "new_vehicle_number", title: string) {
  return helper.accessor((row) => row[id], {
    id,
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title={title} icon={TruckIcon} />
    ),
    cell: ({ row }) =>
      row.original[id] === null ? (
        <span
          className="font-mono text-xs text-muted-foreground"
          title="Not changed: voids and splits keep the plate"
        >
          {row.original.vehicle_number}
        </span>
      ) : (
        <span
          className={
            id === "old_vehicle_number"
              ? "font-mono text-xs text-muted-foreground line-through"
              : "font-mono text-xs font-semibold text-foreground"
          }
        >
          {row.original[id]}
        </span>
      ),
    meta: { title, icon: TruckIcon },
  });
}
