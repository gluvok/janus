"use client";

import { Delete02Icon, Edit01Icon } from "@hugeicons/core-free-icons";
import { appIcons } from "@/lib/icons";
import { createColumnHelper } from "@tanstack/react-table";
import {
  createTimestampColumn,
  createIdColumn,
  createNameColumn,
  createSelectColumn,
  createRowActionsColumn,
  tableMetaOf,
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
    createRowActionsColumn(columnHelper, ({ row, table }) => {
      const user = row.original;
      const meta = tableMetaOf<UsersTableMeta>(table);
      const { canEdit, canDelete } = getUserRowPermissions(meta.currentUser, user);
      const deleteUnavailableReason = getUserDeleteBlockedReason(meta.currentUser, user);

      return {
        details: userDetailsProps(user),
        copyText: user.username,
        copyLabel: "Username",
        actions: [
          canEdit && {
            key: "edit",
            icon: Edit01Icon,
            label: "Edit User",
            onClick: () => meta.onEditUser(user),
          },
          (canDelete || deleteUnavailableReason !== null) && {
            key: "delete",
            icon: Delete02Icon,
            label: "Delete User",
            onClick: () => meta.onDeleteUser(user),
            tone: deleteUnavailableReason ? "unavailable" : "destructive",
            explanation: deleteUnavailableReason
              ? { title: "Deletion Unavailable", description: deleteUnavailableReason }
              : undefined,
          },
        ],
      };
    }),
  ]);
}
