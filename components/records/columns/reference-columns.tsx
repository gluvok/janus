import type { ColumnHelper, RowData } from "@tanstack/react-table";
import type { DataTableFeatures } from "@/components/data-table";
import { RoleBadge } from "@/components/badges/role-badge";
import { columnLabel, type ColumnMetaKey } from "@/components/data-table/columns/column-metadata";
import type { UserReference } from "@/lib/schemas/users";
import { CenterBadgeCell, CenterIdCell, IdNameCell, UserIdCell, VehicleNumberCell } from "./cells";

type Helper<TData extends RowData> = ColumnHelper<DataTableFeatures, TData>;

export function createVehicleNumberColumn<TData extends { vehicle_number: string }>(
  helper: Helper<TData>,
  /** Whether the row's plate was corrected after capture. */
  isEdited: (row: TData) => boolean,
) {
  return helper.accessor((row: TData) => row.vehicle_number, {
    ...columnLabel("vehicle_number"),
    cell: ({ row }) => (
      <VehicleNumberCell value={row.original.vehicle_number} edited={isEdited(row.original)} />
    ),
  });
}

/** The center keys of a row that has one center, such as an entry or a change. */
export const CENTER_KEYS = { name: "center_name", id: "center_id" } as const;

/** A center as "#id name", from the record's center id and name columns. */
export function createCenterNameColumn<
  N extends ColumnMetaKey,
  I extends ColumnMetaKey,
  TData extends Record<N, string> & Record<I, number>,
>(helper: Helper<TData>, keys: { name: N; id: I }) {
  return helper.accessor((row: TData) => row[keys.name], {
    ...columnLabel(keys.name),
    cell: ({ row }) => (
      <CenterBadgeCell id={row.original[keys.id]} name={row.original[keys.name]} />
    ),
  });
}

/** A center's id, opening the center's details. */
export function createCenterIdColumn<
  N extends ColumnMetaKey,
  I extends ColumnMetaKey,
  TData extends Record<N, string> & Record<I, number>,
>(helper: Helper<TData>, keys: { name: N; id: I }) {
  return helper.accessor((row: TData) => row[keys.id], {
    ...columnLabel(keys.id),
    cell: ({ row }) => <CenterIdCell id={row.original[keys.id]} name={row.original[keys.name]} />,
  });
}

/** "#id name" for a person; empty for rows that have none (automatic records). */
export function createPersonColumn<TData extends RowData>(
  helper: Helper<TData>,
  id: ColumnMetaKey,
  getPerson: (row: TData) => { id: number; name: string } | null,
) {
  return helper.accessor((row: TData) => getPerson(row)?.name ?? "", {
    ...columnLabel(id),
    cell: ({ row }) => {
      const person = getPerson(row.original);
      return person ? <IdNameCell id={person.id} name={person.name} /> : null;
    },
  });
}

/** A user's id, opening the user's details; empty for rows that have none. */
export function createUserIdColumn<TData extends RowData>(
  helper: Helper<TData>,
  id: ColumnMetaKey,
  getUser: (row: TData) => UserReference | null,
) {
  return helper.accessor((row: TData) => getUser(row)?.id, {
    ...columnLabel(id),
    cell: ({ row }) => {
      const user = getUser(row.original);
      return user ? <UserIdCell user={user} /> : null;
    },
  });
}

/** A user's username; empty for rows that have none. */
export function createUsernameColumn<TData extends RowData>(
  helper: Helper<TData>,
  id: ColumnMetaKey,
  getUser: (row: TData) => Pick<UserReference, "username"> | null,
) {
  return helper.accessor((row: TData) => getUser(row)?.username ?? "", {
    ...columnLabel(id),
    cell: ({ row }) => {
      const user = getUser(row.original);
      return user ? (
        <span translate="no" className="font-mono text-xs font-medium text-foreground">
          {user.username}
        </span>
      ) : null;
    },
  });
}

/** A user's role; empty for rows that have none. */
export function createRoleColumn<TData extends RowData>(
  helper: Helper<TData>,
  id: ColumnMetaKey,
  getUser: (row: TData) => Pick<UserReference, "role"> | null,
) {
  return helper.accessor((row: TData) => getUser(row)?.role, {
    ...columnLabel(id),
    cell: ({ row }) => {
      const user = getUser(row.original);
      return user ? <RoleBadge role={user.role} /> : null;
    },
  });
}
