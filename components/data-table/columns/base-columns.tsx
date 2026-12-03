"use client";

import type { ColumnDef, ColumnHelper, Row, RowData, Table } from "@tanstack/react-table";
import { Checkbox } from "@/components/ui/checkbox";
import { formatDateTime } from "@/lib/utils";
import { DataTableColumnHeader } from "../column-header";
import type { DataTableFeatures } from "../features";
import { DetailsCellButton, type RowDetailsButtonProps } from "../row-actions";
import { DEFAULT_COLUMN_METADATA } from "./column-metadata";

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

/** A created or last-updated time, shown in the local date and time format. */
export function createTimestampColumn<
  K extends "created_at" | "updated_at",
  TData extends Record<K, string>,
>(columnHelper: ColumnHelper<DataTableFeatures, TData>, key: K, label?: string) {
  const meta = { ...DEFAULT_COLUMN_METADATA[key], ...(label && { label }) };
  return columnHelper.accessor((row: TData) => row[key], {
    id: key,
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title={meta.label} icon={meta.icon} />
    ),
    cell: ({ row }) => (
      <span className="text-xs text-muted-foreground whitespace-nowrap">
        {formatDateTime(row.original[key])}
      </span>
    ),
    meta: {
      title: meta.label,
      icon: meta.icon,
    },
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
