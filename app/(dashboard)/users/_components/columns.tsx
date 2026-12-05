"use client";

import { appIcons } from "@/lib/icons";
import { createColumnHelper } from "@tanstack/react-table";
import {
  DataTableColumnHeader,
  createTimestampColumn,
  createIdColumn,
  createNameColumn,
  createSelectColumn,
  createMenuActionsColumn,
  FullRowActions,
  type DataTableFeatures,
} from "@/components/data-table";
import { RoleBadge } from "@/components/badges/role-badge";
import { getUserDeleteBlockedReason, getUserRowPermissions } from "@/lib/rbac";
import { AtIcon, SecurityCheckIcon } from "@hugeicons/core-free-icons";
import { type User, type UserRow } from "@/lib/schemas/users";
import { UserDetails } from "./user-details";

export interface UsersTableMeta {
  currentUser?: User | null;
  onEditUser: (user: User) => void;
  onDeleteUser: (user: UserRow) => void;
}

const columnHelper = createColumnHelper<DataTableFeatures, UserRow>();

export function getColumns({ canManage }: { canManage: boolean }) {
  const allColumns = [
    ...(canManage ? [createSelectColumn(columnHelper)] : []),
    createIdColumn(columnHelper, ({ row }) => ({
      title: `User #${row.original.id}`,
      icon: appIcons.users,
      compact: true,
      renderDetails: () => <UserDetails user={row.original} />,
    })),
    columnHelper.accessor("username", {
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Username" icon={AtIcon} />
      ),
      cell: ({ row }) => (
        <span className="font-mono text-xs font-medium text-foreground">
          {row.getValue("username")}
        </span>
      ),
      meta: {
        title: "Username",
        icon: AtIcon,
      },
    }),
    createNameColumn(columnHelper),
    columnHelper.accessor("role", {
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Role" icon={SecurityCheckIcon} />
      ),
      cell: ({ row }) => <RoleBadge role={row.getValue("role")} />,
      meta: {
        title: "Role",
        icon: SecurityCheckIcon,
      },
    }),
    createTimestampColumn(columnHelper, "created_at"),
    createTimestampColumn(columnHelper, "updated_at"),
    createMenuActionsColumn(columnHelper, FullRowActions, ({ row, table }) => {
      const user = row.original;
      const meta = table.options.meta as UsersTableMeta;
      const { canEdit, canDelete } = getUserRowPermissions(meta.currentUser, user);
      const deleteUnavailableReason = getUserDeleteBlockedReason(meta.currentUser, user);

      return {
        detailsTitle: `User #${user.id}`,
        detailsIcon: appIcons.users,
        detailsCompact: true,
        renderDetails: () => <UserDetails user={user} />,
        copyText: user.username,
        copyLabel: "Copy Username",
        onEdit: canEdit ? () => meta.onEditUser(user) : undefined,
        editLabel: "Edit User",
        onDelete: canDelete ? () => meta.onDeleteUser(user) : undefined,
        deleteLabel: "Delete User",
        deleteUnavailableReason,
      };
    }),
  ];

  return columnHelper.columns(allColumns);
}
