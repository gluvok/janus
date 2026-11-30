"use client";

import type { ColumnDef, ColumnHelper, Row, RowData, Table } from "@tanstack/react-table";
import { Checkbox } from "@/components/ui/checkbox";
import { DataTableColumnHeader } from "./column-header";
import {
  CopyRowAction,
  EditableRowActions,
  FullRowActions,
  RowDetailsButton,
  type CopyRowActionProps,
  type EditableRowActionsProps,
  type FullRowActionsProps,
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
  ContainerTruck01Icon,
  HashtagIcon,
  Image01Icon,
  Layers01Icon,
  PackageOpenIcon,
  ScaleIcon,
  SecurityCheckIcon,
  TextFontIcon,
  TruckIcon,
  UserArrowLeftRightIcon,
  UserCheck01Icon,
  UserEdit01Icon,
  UserGroupIcon,
  WeightScale01Icon,
} from "@hugeicons/core-free-icons";
import type { DataTableFeatures } from "./features";

export interface ColumnMetaConfig {
  label: string;
  icon: unknown;
}

export const DEFAULT_COLUMN_METADATA: Record<string, ColumnMetaConfig> = {
  id: { label: "ID", icon: HashtagIcon },
  name: { label: "Name", icon: TextFontIcon },
  created_at: { label: "Created At", icon: Calendar01Icon },
  updated_at: { label: "Updated At", icon: Clock01Icon },
  vehicle_number: { label: "Vehicle No.", icon: TruckIcon },
  weight: { label: "Weight", icon: WeightScale01Icon },
  center: { label: "Center", icon: Building01Icon },
  center_id: { label: "Center ID", icon: Building01Icon },
  center_name: { label: "Center", icon: Building01Icon },
  customer: { label: "Customer", icon: UserGroupIcon },
  creator: { label: "Created By", icon: UserEdit01Icon },
  creator_id: { label: "Creator ID", icon: UserEdit01Icon },
  creator_name: { label: "Created By", icon: UserEdit01Icon },
  creator_username: { label: "Creator Username", icon: AtIcon },
  creator_role: { label: "Creator Role", icon: SecurityCheckIcon },
  entry_creator_id: { label: "Entry Creator ID", icon: UserCheck01Icon },
  entry_creator_name: { label: "Entry Created By", icon: UserCheck01Icon },
  entry_creator_username: { label: "Entry Creator Username", icon: AtIcon },
  entry_creator_role: { label: "Entry Creator Role", icon: SecurityCheckIcon },
  entry_id: { label: "Entry ID", icon: WeightScale01Icon },
  in_entry_id: { label: "In Entry ID", icon: WeightScale01Icon },
  out_entry_id: { label: "Out Entry ID", icon: WeightScale01Icon },
  images: { label: "Photos", icon: Camera01Icon },
  photos: { label: "Photos", icon: Image01Icon },
  username: { label: "Username", icon: AtIcon },
  role: { label: "Role", icon: SecurityCheckIcon },
  type: { label: "Type", icon: Layers01Icon },
  weighment: { label: "Weighment", icon: ContainerTruck01Icon },
  automatic_weighment_id: { label: "Weighment", icon: ContainerTruck01Icon },
  net: { label: "Net", icon: ScaleIcon },
  gross: { label: "Gross", icon: appIcons.gross },
  tare: { label: "Tare", icon: PackageOpenIcon },
  net_weight: { label: "Net", icon: ScaleIcon },
  gross_weight: { label: "Gross", icon: appIcons.gross },
  tare_weight: { label: "Tare", icon: PackageOpenIcon },
  in_center: { label: "In Center", icon: Building02Icon },
  in_center_id: { label: "In Center ID", icon: Building02Icon },
  in_center_name: { label: "In Center", icon: Building02Icon },
  out_center: { label: "Out Center", icon: Building03Icon },
  out_center_id: { label: "Out Center ID", icon: Building03Icon },
  out_center_name: { label: "Out Center", icon: Building03Icon },
  in_creator: { label: "In Creator", icon: UserCheck01Icon },
  out_creator: { label: "Out Creator", icon: UserArrowLeftRightIcon },
  in_creator_id: { label: "In Creator ID", icon: UserCheck01Icon },
  in_creator_name: { label: "In Creator", icon: UserCheck01Icon },
  in_creator_username: { label: "In Username", icon: AtIcon },
  in_creator_role: { label: "In Creator Role", icon: SecurityCheckIcon },
  out_creator_id: { label: "Out Creator ID", icon: UserArrowLeftRightIcon },
  out_creator_name: { label: "Out Creator", icon: UserArrowLeftRightIcon },
  out_creator_username: { label: "Out Username", icon: AtIcon },
  out_creator_role: { label: "Out Creator Role", icon: SecurityCheckIcon },
  in_customer: { label: "In Customer", icon: UserCheck01Icon },
  out_customer: { label: "Out Customer", icon: UserArrowLeftRightIcon },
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
) {
  const meta = DEFAULT_COLUMN_METADATA.id;
  return columnHelper.accessor((row) => row.id, {
    id: "id",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title={meta.label} icon={meta.icon} />
    ),
    cell: ({ row }) => <span className="font-mono text-xs">{row.original.id}</span>,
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
  }) => CopyRowActionProps,
) {
  return columnHelper.display({
    id: "actions",
    header: () => <span className="sr-only">Actions</span>,
    cell: ({ row, table }) => {
      const actionProps = getActionProps({ row, table });
      return (
        <div className="flex items-center justify-end gap-0.5">
          <RowDetailsButton
            title={actionProps.detailsTitle}
            renderDetails={actionProps.renderDetails}
            onPrint={actionProps.onDownloadPdf}
            isPrinting={actionProps.isDownloadingPdf}
            printUnavailable={actionProps.disableDownloadPdf}
          />
          <CopyRowAction {...actionProps} />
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
  }) => EditableRowActionsProps,
) {
  return columnHelper.display({
    id: "actions",
    header: () => <span className="sr-only">Actions</span>,
    cell: ({ row, table }) => {
      const actionProps = getActionProps({ row, table });
      return (
        <div className="flex items-center justify-end gap-0.5">
          <RowDetailsButton
            title={actionProps.detailsTitle}
            renderDetails={actionProps.renderDetails}
          />
          <EditableRowActions {...actionProps} />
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
  }) => FullRowActionsProps,
) {
  return columnHelper.display({
    id: "actions",
    header: () => <span className="sr-only">Actions</span>,
    cell: ({ row, table }) => {
      const actionProps = getActionProps({ row, table });
      return (
        <div className="flex items-center justify-end gap-0.5">
          <RowDetailsButton
            title={actionProps.detailsTitle}
            renderDetails={actionProps.renderDetails}
          />
          <FullRowActions {...actionProps} />
        </div>
      );
    },
    enableSorting: false,
    enableHiding: false,
  });
}
