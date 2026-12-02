"use client";

import type { ReactNode } from "react";
import type { ColumnDef, ColumnHelper, Row, RowData, Table } from "@tanstack/react-table";
import { Checkbox } from "@/components/ui/checkbox";
import { DataTableColumnHeader } from "./column-header";
import {
  CopyRowAction,
  DetailsCellButton,
  EditableRowActions,
  FullRowActions,
  RowDetailsButton,
  type CopyRowActionProps,
  type EditableRowActionsProps,
  type FullRowActionsProps,
  type RowDetailsButtonProps,
} from "./row-actions";
import { appIcons } from "@/lib/icons";
import { formatDateTime } from "@/lib/utils";
import {
  AtIcon,
  Building01Icon,
  Building02Icon,
  Building03Icon,
  Calendar01Icon,
  Camera01Icon,
  Clock01Icon,
  ClockArrowDownIcon,
  ClockArrowUpIcon,
  HashtagIcon,
  Layers01Icon,
  NoteIcon,
  PackageOpenIcon,
  ScaleIcon,
  SecurityCheckIcon,
  TextFontIcon,
  TruckIcon,
  UserArrowLeftRightIcon,
  UserCheck01Icon,
  UserEdit01Icon,
  WeightScale01Icon,
} from "@hugeicons/core-free-icons";
import type { DataTableFeatures } from "./features";

export interface ColumnMetaConfig {
  label: string;
  icon: unknown;
}

interface RowDetailsMeta {
  detailsTitle: string;
  detailsIcon?: RowDetailsButtonProps["icon"];
  detailsCompact?: boolean;
  renderDetails: (printAction?: ReactNode) => ReactNode;
}

export const DEFAULT_COLUMN_METADATA: Record<string, ColumnMetaConfig> = {
  id: { label: "ID", icon: HashtagIcon },
  name: { label: "Name", icon: TextFontIcon },
  created_at: { label: "Created At", icon: Calendar01Icon },
  updated_at: { label: "Updated At", icon: Clock01Icon },
  vehicle_number: { label: "Vehicle No.", icon: TruckIcon },
  weight: { label: "Weight", icon: WeightScale01Icon },
  center_id: { label: "Center ID", icon: Building01Icon },
  center_name: { label: "Center", icon: Building01Icon },
  creator_id: { label: "Creator ID", icon: UserEdit01Icon },
  creator_name: { label: "Created By", icon: UserEdit01Icon },
  creator_username: { label: "Creator Username", icon: AtIcon },
  creator_role: { label: "Creator Role", icon: SecurityCheckIcon },
  in_entry_id: { label: "In Entry ID", icon: WeightScale01Icon },
  out_entry_id: { label: "Out Entry ID", icon: WeightScale01Icon },
  images: { label: "Photos", icon: Camera01Icon },
  username: { label: "Username", icon: AtIcon },
  role: { label: "Role", icon: SecurityCheckIcon },
  type: { label: "Type", icon: Layers01Icon },
  net: { label: "Net", icon: ScaleIcon },
  gross: { label: "Gross", icon: appIcons.gross },
  tare: { label: "Tare", icon: PackageOpenIcon },
  in_center: { label: "In Center", icon: Building02Icon },
  in_center_id: { label: "In Center ID", icon: Building02Icon },
  in_center_name: { label: "In Center", icon: Building02Icon },
  out_center: { label: "Out Center", icon: Building03Icon },
  out_center_id: { label: "Out Center ID", icon: Building03Icon },
  out_center_name: { label: "Out Center", icon: Building03Icon },
  in_creator_id: { label: "In Creator ID", icon: UserCheck01Icon },
  in_creator_name: { label: "In Creator", icon: UserCheck01Icon },
  in_creator_username: { label: "In Username", icon: AtIcon },
  in_creator_role: { label: "In Creator Role", icon: SecurityCheckIcon },
  out_creator_id: { label: "Out Creator ID", icon: UserArrowLeftRightIcon },
  out_creator_name: { label: "Out Creator", icon: UserArrowLeftRightIcon },
  out_creator_username: { label: "Out Username", icon: AtIcon },
  out_creator_role: { label: "Out Creator Role", icon: SecurityCheckIcon },
  old_vehicle_number: { label: "Old Vehicle No.", icon: TruckIcon },
  new_vehicle_number: { label: "New Vehicle No.", icon: TruckIcon },
  action: { label: "Action", icon: appIcons.changelog },
  entry_id: { label: "Entry", icon: appIcons.entries },
  weighment_id: { label: "Weighment", icon: appIcons.weighments },
  entry_type: { label: "Entry Type", icon: Layers01Icon },
  reason: { label: "Reason", icon: NoteIcon },
  actor_name: { label: "Changed By", icon: UserEdit01Icon },
  actor_id: { label: "Changed By ID", icon: UserEdit01Icon },
  actor_role: { label: "Changed By Role", icon: SecurityCheckIcon },
  in_time: { label: "In Time", icon: ClockArrowDownIcon },
  out_time: { label: "Out Time", icon: ClockArrowUpIcon },
};

export function createSelectColumn<TData extends RowData>(
  columnHelper: ColumnHelper<DataTableFeatures, TData>,
): ColumnDef<DataTableFeatures, TData, unknown> {
  return columnHelper.display({
    id: "select",
    header: ({ table }) => (
      <div className="flex items-center justify-center">
        <Checkbox
          checked={table.getIsAllPageRowsSelected()}
          indeterminate={table.getIsSomePageRowsSelected() && !table.getIsAllPageRowsSelected()}
          onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
          aria-label="Select all"
          className="size-4"
        />
      </div>
    ),
    cell: ({ row }) => (
      <div className="flex items-center justify-center">
        <Checkbox
          checked={row.getIsSelected()}
          onCheckedChange={(value) => row.toggleSelected(!!value)}
          aria-label="Select row"
          className="size-4"
        />
      </div>
    ),
    enableSorting: false,
    enableHiding: false,
  });
}

export function createIdColumn<TData extends { id: number }>(
  columnHelper: ColumnHelper<DataTableFeatures, TData>,
  /** When given, the ID opens the row's details, like the eye button. */
  getDetails?: (props: {
    row: Row<DataTableFeatures, TData>;
    table: Table<DataTableFeatures, TData>;
  }) => RowDetailsButtonProps,
) {
  const meta = DEFAULT_COLUMN_METADATA.id;
  return columnHelper.accessor((row) => row.id, {
    id: "id",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title={meta.label} icon={meta.icon} />
    ),
    cell: ({ row, table }) =>
      getDetails ? (
        <DetailsCellButton {...getDetails({ row, table })}>{row.original.id}</DetailsCellButton>
      ) : (
        <span className="font-mono text-xs">{row.original.id}</span>
      ),
    meta: {
      title: meta.label,
      icon: meta.icon,
    },
  });
}

export function createCreatedAtColumn<TData extends { created_at: string }>(
  columnHelper: ColumnHelper<DataTableFeatures, TData>,
) {
  const meta = DEFAULT_COLUMN_METADATA.created_at;
  return columnHelper.accessor((row) => row.created_at, {
    id: "created_at",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title={meta.label} icon={meta.icon} />
    ),
    cell: ({ row }) => (
      <span className="text-xs text-muted-foreground whitespace-nowrap">
        {formatDateTime(row.original.created_at)}
      </span>
    ),
    meta: {
      title: meta.label,
      icon: meta.icon,
    },
  });
}

export function createUpdatedAtColumn<TData extends { updated_at: string }>(
  columnHelper: ColumnHelper<DataTableFeatures, TData>,
) {
  const meta = DEFAULT_COLUMN_METADATA.updated_at;
  return columnHelper.accessor((row) => row.updated_at, {
    id: "updated_at",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title={meta.label} icon={meta.icon} />
    ),
    cell: ({ row }) => (
      <span className="text-xs text-muted-foreground whitespace-nowrap">
        {formatDateTime(row.original.updated_at)}
      </span>
    ),
    meta: {
      title: meta.label,
      icon: meta.icon,
    },
    enableSorting: true,
  });
}

export function createNameColumn<TData extends { name: string }>(
  columnHelper: ColumnHelper<DataTableFeatures, TData>,
) {
  const meta = DEFAULT_COLUMN_METADATA.name;

  return columnHelper.accessor((row) => row.name, {
    id: "name",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title={meta.label} icon={meta.icon} />
    ),
    cell: ({ row }) => <span className="font-medium text-xs">{row.original.name}</span>,
    meta: {
      title: meta.label,
      icon: meta.icon,
    },
  });
}

export function createCopyActionsColumn<TData extends RowData>(
  columnHelper: ColumnHelper<DataTableFeatures, TData>,
  getActionProps: (props: {
    row: Row<DataTableFeatures, TData>;
    table: Table<DataTableFeatures, TData>;
  }) => CopyRowActionProps & RowDetailsMeta,
) {
  return columnHelper.display({
    id: "actions",
    header: () => <span className="sr-only">Actions</span>,
    cell: ({ row, table }) => {
      const { renderDetails, detailsIcon, detailsCompact, ...copyProps } = getActionProps({
        row,
        table,
      });
      return (
        <div className="flex items-center justify-end gap-0.5">
          <RowDetailsButton
            title={copyProps.detailsTitle}
            icon={detailsIcon}
            compact={detailsCompact}
            renderDetails={renderDetails}
            onPrint={copyProps.onDownloadPdf}
            isPrinting={copyProps.isDownloadingPdf}
            printUnavailable={copyProps.disableDownloadPdf}
          />
          <CopyRowAction {...copyProps} />
        </div>
      );
    },
    enableSorting: false,
    enableHiding: false,
  });
}

export function createEditableActionsColumn<TData extends RowData>(
  columnHelper: ColumnHelper<DataTableFeatures, TData>,
  getActionProps: (props: {
    row: Row<DataTableFeatures, TData>;
    table: Table<DataTableFeatures, TData>;
  }) => EditableRowActionsProps & RowDetailsMeta,
) {
  return columnHelper.display({
    id: "actions",
    header: () => <span className="sr-only">Actions</span>,
    cell: ({ row, table }) => {
      const { detailsTitle, detailsIcon, detailsCompact, renderDetails, ...menuProps } =
        getActionProps({ row, table });
      return (
        <div className="flex items-center justify-end gap-0.5">
          <RowDetailsButton
            title={detailsTitle}
            icon={detailsIcon}
            compact={detailsCompact}
            renderDetails={renderDetails}
          />
          <EditableRowActions {...menuProps} />
        </div>
      );
    },
    enableSorting: false,
    enableHiding: false,
  });
}

export function createFullActionsColumn<TData extends RowData>(
  columnHelper: ColumnHelper<DataTableFeatures, TData>,
  getActionProps: (props: {
    row: Row<DataTableFeatures, TData>;
    table: Table<DataTableFeatures, TData>;
  }) => FullRowActionsProps & RowDetailsMeta,
) {
  return columnHelper.display({
    id: "actions",
    header: () => <span className="sr-only">Actions</span>,
    cell: ({ row, table }) => {
      const { detailsTitle, detailsIcon, detailsCompact, renderDetails, ...menuProps } =
        getActionProps({ row, table });
      return (
        <div className="flex items-center justify-end gap-0.5">
          <RowDetailsButton
            title={detailsTitle}
            icon={detailsIcon}
            compact={detailsCompact}
            renderDetails={renderDetails}
          />
          <FullRowActions {...menuProps} />
        </div>
      );
    },
    enableSorting: false,
    enableHiding: false,
  });
}
