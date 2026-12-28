"use client";

import type { ColumnDef, ColumnHelper, Row, RowData, Table } from "@tanstack/react-table";
import { Checkbox } from "@/components/ui/checkbox";
import { formatDateTime } from "@/lib/utils";
import type { DataTableFeatures } from "../features";
import { DetailsCellButton, type RowDetailsButtonProps } from "../row-actions";
import { COLUMN_META, columnLabel } from "./column-metadata";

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
          aria-label="Select all rows on this page"
          className="size-4"
        />
      </div>
    ),
    cell: ({ row }) => (
      <div className="flex items-center justify-center">
        <Checkbox
          checked={row.getIsSelected()}
          onCheckedChange={(value) => row.toggleSelected(!!value)}
          aria-label={`Select row ${row.id}`}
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
  /** The ID opens the row's details, like the eye button. */
  getDetails: (props: {
    row: Row<DataTableFeatures, TData>;
    table: Table<DataTableFeatures, TData>;
  }) => RowDetailsButtonProps,
) {
  return columnHelper.accessor((row) => row.id, {
    ...columnLabel("id"),
    cell: ({ row, table }) => (
      <DetailsCellButton {...getDetails({ row, table })}>{row.original.id}</DetailsCellButton>
    ),
  });
}

/** A created or last-updated time, shown in the local date and time format. */
export function createTimestampColumn<
  K extends "created_at" | "updated_at",
  TData extends Record<K, string>,
>(columnHelper: ColumnHelper<DataTableFeatures, TData>, key: K, title?: string) {
  return columnHelper.accessor((row: TData) => row[key], {
    id: key,
    cell: ({ row }) => (
      <span className="text-xs text-muted-foreground whitespace-nowrap tabular-nums">
        {formatDateTime(row.original[key])}
      </span>
    ),
    meta: { ...COLUMN_META[key], ...(title && { title }) },
  });
}

export function createNameColumn<TData extends { name: string }>(
  columnHelper: ColumnHelper<DataTableFeatures, TData>,
) {
  return columnHelper.accessor((row) => row.name, {
    ...columnLabel("name"),
    cell: ({ row }) => <span className="font-medium text-xs">{row.original.name}</span>,
  });
}
