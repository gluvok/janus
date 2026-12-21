"use client";

import { appIcons } from "@/lib/icons";
import { createColumnHelper } from "@tanstack/react-table";
import {
  createTimestampColumn,
  createIdColumn,
  createNameColumn,
  createSelectColumn,
  createMenuActionsColumn,
  FullRowActions,
  type DataTableFeatures,
  type RowDetailsButtonProps,
} from "@/components/data-table";
import {
  createRoleColumn,
  createUsernameColumn,
} from "@/components/records/columns/reference-columns";
import { getUserDeleteBlockedReason, getUserRowPermissions } from "@/lib/rbac";
import { type User, type UserRow } from "@/lib/schemas/users";
import { UserDetails } from "./user-details";

export interface UsersTableMeta {
  currentUser?: User | null;
  onEditUser: (user: User) => void;
  onDeleteUser: (user: UserRow) => void;
}

const columnHelper = createColumnHelper<DataTableFeatures, UserRow>();

/** The user's details dialog, shared by its ID cell and its eye button. */
function userDetailsProps(user: UserRow): RowDetailsButtonProps {
  return {
    title: `User #${user.id}`,
    icon: appIcons.users,
    compact: true,
    renderDetails: () => <UserDetails user={user} />,
  };
}

export function getColumns({ canManage }: { canManage: boolean }) {
  return columnHelper.columns([
    ...(canManage ? [createSelectColumn(columnHelper)] : []),
    createIdColumn(columnHelper, ({ row }) => userDetailsProps(row.original)),
    createUsernameColumn(columnHelper, "username", (user) => user),
    createNameColumn(columnHelper),
    createRoleColumn(columnHelper, "role", (user) => user),
    createTimestampColumn(columnHelper, "created_at"),
    createTimestampColumn(columnHelper, "updated_at"),
    createMenuActionsColumn(columnHelper, FullRowActions, ({ row, table }) => {
      const user = row.original;
      const meta = table.options.meta as UsersTableMeta;
      const { canEdit, canDelete } = getUserRowPermissions(meta.currentUser, user);
      const deleteUnavailableReason = getUserDeleteBlockedReason(meta.currentUser, user);

      return {
        details: userDetailsProps(user),
        copyText: user.username,
        copyLabel: "Copy Username",
        onEdit: canEdit ? () => meta.onEditUser(user) : undefined,
        editLabel: "Edit User",
        onDelete: canDelete ? () => meta.onDeleteUser(user) : undefined,
        deleteLabel: "Delete User",
        deleteUnavailableReason,
      };
    }),
  ]);
}
