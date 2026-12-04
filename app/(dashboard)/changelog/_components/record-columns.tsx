"use client";

import { createColumnHelper } from "@tanstack/react-table";
import { Badge } from "@/components/ui/badge";
import {
  DataTableColumnHeader,
  DetailsCellButton,
  type DataTableFeatures,
} from "@/components/data-table";
import { EntryDetails } from "@/components/records/details/entry-details";
import { WeighmentDetails } from "@/components/records/details/weighment-details";
import { TruckIcon } from "@hugeicons/core-free-icons";
import { appIcons } from "@/lib/icons";
import type { Changelog } from "@/lib/schemas/changelog";
import { isManualEntry } from "@/lib/schemas/entries";
import { isManualWeighment } from "@/lib/schemas/weighments";

export const helper = createColumnHelper<DataTableFeatures, Changelog>();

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

/** The weighment the entry was in, opening its details; marked when it no longer exists. */
export const weighmentColumn = helper.accessor((row) => row.weighment_id, {
  id: "weighment_id",
  header: ({ column }) => (
    <DataTableColumnHeader column={column} title="Weighment" icon={appIcons.weighments} />
  ),
  cell: ({ row }) => {
    const { weighment_id: weighmentId, entry } = row.original;
    if (weighmentId === null) {
      return <span className="text-2xs text-muted-foreground">Unlinked</span>;
    }
    // An entry is in one weighment at most, so a different one means this one is gone.
    const weighment = entry.weighment?.id === weighmentId ? entry.weighment : null;
    if (weighment === null) {
      return (
        <Badge
          variant="outline"
          className="font-mono text-2xs font-normal text-muted-foreground"
          title="This weighment no longer exists: its entries were paired again"
        >
          #{weighmentId}
        </Badge>
      );
    }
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
  },
  meta: { title: "Weighment", icon: appIcons.weighments },
});

export /**
 * A plate before or after a correction. Voids don't change the plate, so their rows show the
 * entry's plate greyed out in both columns.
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
          title="Not changed: voids keep the plate"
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
