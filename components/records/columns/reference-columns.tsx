"use client";

import type { ColumnHelper, RowData } from "@tanstack/react-table";
import {
  DEFAULT_COLUMN_METADATA,
  DataTableColumnHeader,
  type DataTableFeatures,
} from "@/components/data-table";
import type { AppIcon } from "@/lib/icons";
import {
  CenterBadgeCell,
  CenterIdCell,
  IdNameCell,
  UserIdCell,
  VehicleNumberCell,
  type UserReference,
} from "./cells";

type Helper<TData extends RowData> = ColumnHelper<DataTableFeatures, TData>;

interface ColumnLabel {
  id: string;
  title: string;
  icon: AppIcon;
}

export function createVehicleNumberColumn<TData extends { vehicle_number: string }>(
  helper: Helper<TData>,
) {
  const { label, icon } = DEFAULT_COLUMN_METADATA.vehicle_number;
  return helper.accessor((row: TData) => row.vehicle_number, {
    id: "vehicle_number",
    header: ({ column }) => <DataTableColumnHeader column={column} title={label} icon={icon} />,
    cell: ({ row }) => <VehicleNumberCell value={row.original.vehicle_number} />,
    meta: { title: label, icon },
  });
}

/** A center as "#id name", from the record's center id and name columns. */
export function createCenterNameColumn<
  N extends string,
  I extends string,
  TData extends Record<N, string> & Record<I, number>,
>(helper: Helper<TData>, keys: { name: N; id: I }, title: string, icon: AppIcon) {
  return helper.accessor((row: TData) => row[keys.name], {
    id: keys.name,
    header: ({ column }) => <DataTableColumnHeader column={column} title={title} icon={icon} />,
    cell: ({ row }) => (
      <CenterBadgeCell id={row.original[keys.id]} name={row.original[keys.name]} />
    ),
    meta: { title, icon },
  });
}

/** A center's id, opening the center's details. */
export function createCenterIdColumn<
  N extends string,
  I extends string,
  TData extends Record<N, string> & Record<I, number>,
>(helper: Helper<TData>, keys: { name: N; id: I }, title: string, icon: AppIcon) {
  return helper.accessor((row: TData) => row[keys.id], {
    id: keys.id,
    header: ({ column }) => <DataTableColumnHeader column={column} title={title} icon={icon} />,
    cell: ({ row }) => <CenterIdCell id={row.original[keys.id]} name={row.original[keys.name]} />,
    meta: { title, icon },
  });
}

/** "#id name" for a person; empty for rows that have none (automatic records). */
export function createPersonColumn<TData extends RowData>(
  helper: Helper<TData>,
  { id, title, icon }: ColumnLabel,
  getPerson: (row: TData) => { id: number; name: string } | null,
) {
  return helper.accessor((row: TData) => getPerson(row)?.name ?? "", {
    id,
    header: ({ column }) => <DataTableColumnHeader column={column} title={title} icon={icon} />,
    cell: ({ row }) => {
      const person = getPerson(row.original);
      return person && <IdNameCell id={person.id} name={person.name} />;
    },
    meta: { title, icon },
  });
}

/** A user's id, opening the user's details; empty for rows that have none. */
export function createUserIdColumn<TData extends RowData>(
  helper: Helper<TData>,
  { id, title, icon }: ColumnLabel,
  getUser: (row: TData) => UserReference | null,
) {
  return helper.accessor((row: TData) => getUser(row)?.id, {
    id,
    header: ({ column }) => <DataTableColumnHeader column={column} title={title} icon={icon} />,
    cell: ({ row }) => {
      const user = getUser(row.original);
      return user && <UserIdCell user={user} />;
    },
    meta: { title, icon },
  });
}
