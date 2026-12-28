"use client";

import { createColumnHelper, type ColumnDef } from "@tanstack/react-table";
import { DetailsCellButton, type DataTableFeatures } from "@/components/data-table";
import { columnLabel } from "@/components/data-table/columns/column-metadata";
import { EntryDetails } from "@/components/records/details/entry-details";
import { KgCell } from "@/components/records/columns/cells";
import { appIcons } from "@/lib/icons";
import { recordLabel } from "@/lib/record-kind";
import type { Weighment } from "@/lib/schemas/weighments";
import type { Direction } from "@/lib/schemas/weighments/sides";
import { formatDateTime } from "@/lib/utils";
import { entryFromWeighment } from "./entry-from-weighment";

export const helper = createColumnHelper<DataTableFeatures, Weighment>();

export function createWeightColumn(
  id: "net" | "gross" | "tare",
  emphasis = false,
): ColumnDef<DataTableFeatures, Weighment, number> {
  return helper.accessor((row) => row[id], {
    ...columnLabel(id),
    cell: ({ row }) => <KgCell value={row.original[id]} emphasis={emphasis} />,
  });
}

/** When an entry was captured, with that entry's id beside it. */
export function createTimeColumn(
  direction: Direction,
): ColumnDef<DataTableFeatures, Weighment, string> {
  const id = `${direction}_time` as const;
  const entryId = `${direction}_entry_id` as const;
  return helper.accessor((row) => row[id], {
    ...columnLabel(id),
    cell: ({ row }) => (
      <div className="flex items-baseline gap-1.5 whitespace-nowrap text-xs">
        <span className="text-muted-foreground tabular-nums">
          {formatDateTime(row.original[id])}
        </span>
        <span className="font-mono text-2xs tabular-nums text-muted-foreground">
          #{row.original[entryId]}
        </span>
      </div>
    ),
  });
}

/** One of the weighment's two entries, opening that entry's details. */
export function createEntryIdColumn(
  direction: Direction,
): ColumnDef<DataTableFeatures, Weighment, number> {
  const id = `${direction}_entry_id` as const;
  return helper.accessor((row) => row[id], {
    ...columnLabel(id),
    cell: ({ row }) => (
      <DetailsCellButton
        title={recordLabel("entry", row.original[id])}
        icon={appIcons.entries}
        renderDetails={() => <EntryDetails entry={entryFromWeighment(row.original, direction)} />}
      >
        {row.original[id]}
      </DetailsCellButton>
    ),
  });
}
