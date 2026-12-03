"use client";

import { appIcons } from "@/lib/icons";
import type { ReactNode } from "react";
import { createColumnHelper, type ColumnDef, type Row, type Table } from "@tanstack/react-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DataTableColumnHeader,
  createCreatedAtColumn,
  createUpdatedAtColumn,
  createIdColumn,
  createSelectColumn,
  createCopyActionsColumn,
  DetailsCellButton,
  type DataTableFeatures,
  type RowDetailsButtonProps,
} from "@/components/data-table";
import {
  CenterReferenceDetails,
  UserReferenceDetails,
} from "@/components/record-details/reference-details";
import { EntryTypeBadge } from "@/components/badges/weighment-type-badge";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Building02Icon,
  ContainerTruck01Icon,
  Image01Icon,
  Layers01Icon,
  ScaleIcon,
  TruckIcon,
  UserEdit01Icon,
} from "@hugeicons/core-free-icons";
import { EmptyPhotosPill } from "@/components/photos/empty-photos-pill";
import type { PhotoItem } from "@/components/photos/types";
import type { EntityMode } from "@/stores/use-mode-store";
import { isManualEntry, type AutomaticEntry, type ManualEntry } from "@/lib/schemas/entries";
import type { Weighment } from "@/lib/schemas/weighments";
import { EntryDetails } from "@/components/records/details/entry-details";
import { formatKg } from "@/lib/utils";

export type EntryRow = AutomaticEntry | ManualEntry;

export interface EntriesTableMeta {
  onViewPhotos: (payload: {
    weighmentId: number;
    vehicleNumber: string;
    inCenter: { id: number; name: string };
    outCenter: { id: number; name: string } | null;
    images: PhotoItem[];
  }) => void;
  onDownloadPdf: (entry: EntryRow) => void;
  isDownloadingPdf: (id: number) => boolean;
  /** Both are unset when the role may never correct plates in this mode. */
  canCorrectPlate?: (entry: EntryRow) => boolean;
  onCorrectPlate?: (entry: EntryRow) => void;
  canVoid: boolean;
  onVoid: (entry: EntryRow) => void;
  onViewChangelog: (entry: EntryRow) => void;
  onViewWeighment: (weighment: Weighment) => void;
}

const helper = createColumnHelper<DataTableFeatures, EntryRow>();

/** The entry's details dialog, shared by its ID cell and its eye button. */
function entryDetailsProps({
  row,
  table,
}: {
  row: Row<DataTableFeatures, EntryRow>;
  table: Table<DataTableFeatures, EntryRow>;
}): RowDetailsButtonProps {
  const meta = table.options.meta as EntriesTableMeta;
  return {
    title: `Entry #${row.original.id}`,
    icon: appIcons.entries,
    renderDetails: (printAction?: ReactNode) => (
      <EntryDetails
        printAction={printAction}
        entry={row.original}
        mode={isManualEntry(row.original) ? "manual" : "automatic"}
      />
    ),
    onPrint: () => meta.onDownloadPdf(row.original),
    isPrinting: meta.isDownloadingPdf(row.original.id),
    printUnavailable: row.original.type === "void",
  };
}

const leadingSharedColumns: ColumnDef<DataTableFeatures, EntryRow, any>[] = [
  createSelectColumn(helper),
  createIdColumn(helper, entryDetailsProps),
  helper.accessor((row) => row.vehicle_number, {
    id: "vehicle_number",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Vehicle No." icon={TruckIcon} />
    ),
    cell: ({ row }) => (
      <span className="font-mono text-xs font-semibold text-foreground">
        {row.original.vehicle_number}
      </span>
    ),
    meta: { title: "Vehicle No.", icon: TruckIcon },
  }),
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
    cell: ({ row }) => (
      <div className="flex items-baseline gap-1 font-mono text-xs">
        <span className="font-bold text-foreground">{formatKg(row.original.weight)}</span>
        <span className="text-2xs text-muted-foreground">kg</span>
      </div>
    ),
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
  helper.accessor((row) => row.center_name, {
    id: "center_name",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Center" icon={Building02Icon} />
    ),
    cell: ({ row }) => (
      <Badge variant="secondary" className="text-xs font-normal">
        <span className="font-mono text-muted-foreground">#{row.original.center_id}</span>
        <span>{row.original.center_name}</span>
      </Badge>
    ),
    meta: { title: "Center", icon: Building02Icon },
  }),
  helper.accessor((row) => row.center_id, {
    id: "center_id",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Center ID" icon={Building02Icon} />
    ),
    cell: ({ row }) => (
      <DetailsCellButton
        title={`Center #${row.original.center_id}`}
        icon={appIcons.centers}
        compact
        renderDetails={() => (
          <CenterReferenceDetails id={row.original.center_id} name={row.original.center_name} />
        )}
      >
        #{row.original.center_id}
      </DetailsCellButton>
    ),
    meta: { title: "Center ID", icon: Building02Icon },
  }),
];

const photosColumn: ColumnDef<DataTableFeatures, EntryRow, any> = helper.display({
  id: "photos",
  header: ({ column }) => (
    <DataTableColumnHeader column={column} title="Photos" icon={Image01Icon} />
  ),
  cell: ({ row, table }) => {
    const images = row.original.images;
    const totalCount = images.length;

    if (totalCount === 0) {
      return <EmptyPhotosPill />;
    }

    const photos: PhotoItem[] = images.map((url) => ({ url, direction: "in" }));
    const meta = table.options.meta as EntriesTableMeta;

    return (
      <Button
        type="button"
        variant="outline"
        size="xs"
        onClick={() =>
          meta.onViewPhotos({
            weighmentId: row.original.id,
            vehicleNumber: row.original.vehicle_number,
            inCenter: { id: row.original.center_id, name: row.original.center_name },
            outCenter: null,
            images: photos,
          })
        }
        className="h-5 gap-1 rounded-full px-2 py-0 text-2xs text-muted-foreground hover:border-primary/40 hover:bg-primary/5 hover:text-primary transition-colors cursor-pointer"
        title={`View ${totalCount} photo${totalCount > 1 ? "s" : ""}`}
      >
        <HugeiconsIcon icon={Image01Icon} className="size-3" />
        <span>{totalCount}</span>
      </Button>
    );
  },
  meta: { title: "Photos", icon: Image01Icon },
  enableSorting: false,
});

const manualCreatorColumns: ColumnDef<DataTableFeatures, EntryRow, any>[] = [
  helper.accessor((row) => ("creator_name" in row ? row.creator_name : ""), {
    id: "creator_name",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Created By" icon={UserEdit01Icon} />
    ),
    cell: ({ row }) => {
      if (!("creator_name" in row.original)) return null;
      return (
        <div className="flex items-center gap-1.5 whitespace-nowrap text-xs">
          <span className="font-mono text-muted-foreground">#{row.original.creator_id}</span>
          <span className="font-medium text-foreground">{row.original.creator_name}</span>
        </div>
      );
    },
    meta: { title: "Created By", icon: UserEdit01Icon },
  }),
  helper.accessor((row) => (isManualEntry(row) ? row.creator_id : 0), {
    id: "creator_id",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Creator ID" icon={UserEdit01Icon} />
    ),
    cell: ({ row }) => {
      const entry = row.original;
      if (!isManualEntry(entry)) return null;
      return (
        <DetailsCellButton
          title={`User #${entry.creator_id}`}
          icon={appIcons.users}
          compact
          renderDetails={() => (
            <UserReferenceDetails
              id={entry.creator_id}
              name={entry.creator_name}
              username={entry.creator_username}
              role={entry.creator_role}
            />
          )}
        >
          #{entry.creator_id}
        </DetailsCellButton>
      );
    },
    meta: { title: "Creator ID", icon: UserEdit01Icon },
  }),
];

const trailingSharedColumns: ColumnDef<DataTableFeatures, EntryRow, any>[] = [
  createCreatedAtColumn(helper),
  createUpdatedAtColumn(helper),
  createCopyActionsColumn<EntryRow>(helper, ({ row, table }) => {
    const meta = table.options.meta as EntriesTableMeta;
    const { onCorrectPlate } = meta;
    const isVoided = row.original.type === "void";
    const isLinked = row.original.weighment_id !== null;
    const voidDisabled = !meta.canVoid || isLinked || isVoided;
    const editDisabled = meta.canCorrectPlate ? !meta.canCorrectPlate(row.original) : isVoided;

    const details = entryDetailsProps({ row, table });

    return {
      detailsTitle: details.title,
      detailsIcon: details.icon,
      renderDetails: details.renderDetails,
      copyText: row.original.vehicle_number,
      copyLabel: "Copy Vehicle No.",
      onDownloadPdf: () => meta.onDownloadPdf(row.original),
      isDownloadingPdf: meta.isDownloadingPdf(row.original.id),
      disableDownloadPdf: isVoided,
      onEdit: onCorrectPlate && (() => onCorrectPlate(row.original)),
      editLabel: "Correct Plate",
      disableEdit: editDisabled,
      onVoid: () => meta.onVoid(row.original),
      voidLabel: "Mark as Void",
      voidDisabled,
      onViewChangelog:
        row.original.changelogs.length > 0 ? () => meta.onViewChangelog(row.original) : undefined,
    };
  }),
];

export function getEntryColumns(mode: EntityMode): ColumnDef<DataTableFeatures, EntryRow, any>[] {
  if (mode === "automatic") {
    return [...leadingSharedColumns, photosColumn, ...trailingSharedColumns];
  }

  return [...leadingSharedColumns, ...manualCreatorColumns, photosColumn, ...trailingSharedColumns];
}
