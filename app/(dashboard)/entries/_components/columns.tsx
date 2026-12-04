"use client";

import { createColumnHelper, type ColumnDef } from "@tanstack/react-table";
import { Button } from "@/components/ui/button";
import {
  DataTableColumnHeader,
  createSelectColumn,
  createTimestampColumn,
  type DataTableFeatures,
} from "@/components/data-table";
import { EntryTypeBadge } from "@/components/badges/weighment-type-badge";
import { EntryDetails } from "@/components/records/details/entry-details";
import { KgCell } from "@/components/records/columns/cells";
import {
  createPhotosColumn,
  createRecordActionsColumn,
  createRecordIdColumn,
  type RecordDetailsConfig,
} from "@/components/records/columns/record-columns";
import {
  createCenterIdColumn,
  createCenterNameColumn,
  createPersonColumn,
  createUserIdColumn,
  createVehicleNumberColumn,
} from "@/components/records/columns/reference-columns";
import type { RecordTableMeta } from "@/components/records/table/types";
import {
  Building02Icon,
  ContainerTruck01Icon,
  Layers01Icon,
  ScaleIcon,
  UserEdit01Icon,
} from "@hugeicons/core-free-icons";
import { appIcons } from "@/lib/icons";
import { isManualEntry, type Entry } from "@/lib/schemas/entries";
import type { Weighment } from "@/lib/schemas/weighments";
import type { EntityMode } from "@/stores/use-mode-store";

export type EntryRow = Entry;

export interface EntriesTableMeta extends RecordTableMeta<EntryRow> {
  onViewWeighment: (weighment: Weighment) => void;
}

const helper = createColumnHelper<DataTableFeatures, EntryRow>();

const DETAILS: RecordDetailsConfig<EntryRow> = {
  label: "Entry",
  icon: appIcons.entries,
  renderDetails: (entry, printAction) => (
    <EntryDetails
      printAction={printAction}
      entry={entry}
      mode={isManualEntry(entry) ? "manual" : "automatic"}
    />
  ),
};

const CENTER_KEYS = { name: "center_name", id: "center_id" } as const;

function creatorOf(entry: EntryRow) {
  if (!isManualEntry(entry)) return null;
  return {
    id: entry.creator_id,
    name: entry.creator_name,
    username: entry.creator_username,
    role: entry.creator_role,
  };
}

const leadingColumns: ColumnDef<DataTableFeatures, EntryRow, any>[] = [
  createSelectColumn(helper),
  createRecordIdColumn(helper, DETAILS),
  createVehicleNumberColumn(helper),
  helper.accessor((row) => row.type, {
    id: "type",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Type" icon={Layers01Icon} />
    ),
    cell: ({ row }) => <EntryTypeBadge type={row.original.type} />,
    meta: { title: "Type", icon: Layers01Icon },
  }),
  helper.accessor((row) => row.weight, {
    id: "weight",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Weight" icon={ScaleIcon} />
    ),
    cell: ({ row }) => <KgCell value={row.original.weight} emphasis />,
    meta: { title: "Weight", icon: ScaleIcon },
  }),
  helper.accessor((row) => row.weighment_id, {
    id: "weighment_id",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Weighment" icon={ContainerTruck01Icon} />
    ),
    cell: ({ row, table }) => {
      const weighment = row.original.weighment;
      if (weighment === null) {
        return <span className="text-2xs text-muted-foreground">Unlinked</span>;
      }
      const meta = table.options.meta as EntriesTableMeta;
      return (
        <Button
          type="button"
          variant="outline"
          size="xs"
          onClick={() => meta.onViewWeighment(weighment)}
          className="h-5 rounded-full px-2 py-0 font-mono text-2xs font-normal hover:border-primary/40 hover:bg-primary/5 hover:text-primary transition-colors cursor-pointer"
          title={`View weighment #${weighment.id}`}
        >
          #{weighment.id}
        </Button>
      );
    },
    meta: { title: "Weighment", icon: ContainerTruck01Icon },
  }),
  createCenterNameColumn(helper, CENTER_KEYS, "Center", Building02Icon),
  createCenterIdColumn(helper, CENTER_KEYS, "Center ID", Building02Icon),
];

const creatorColumns: ColumnDef<DataTableFeatures, EntryRow, any>[] = [
  createPersonColumn(
    helper,
    { id: "creator_name", title: "Created By", icon: UserEdit01Icon },
    creatorOf,
  ),
  createUserIdColumn(
    helper,
    { id: "creator_id", title: "Creator ID", icon: UserEdit01Icon },
    creatorOf,
  ),
];

const photosColumn = createPhotosColumn(helper, (entry) => ({
  recordId: entry.id,
  vehicleNumber: entry.vehicle_number,
  inCenter: { id: entry.center_id, name: entry.center_name },
  outCenter: null,
  images: entry.images.map((url) => ({ url, direction: "in" as const })),
}));

const trailingColumns: ColumnDef<DataTableFeatures, EntryRow, any>[] = [
  createTimestampColumn(helper, "created_at"),
  createTimestampColumn(helper, "updated_at"),
  createRecordActionsColumn(helper, {
    ...DETAILS,
    isLinked: (entry) => entry.weighment_id !== null,
  }),
];

export function getEntryColumns(mode: EntityMode): ColumnDef<DataTableFeatures, EntryRow, any>[] {
  return [
    ...leadingColumns,
    ...(mode === "manual" ? creatorColumns : []),
    photosColumn,
    ...trailingColumns,
  ];
}
