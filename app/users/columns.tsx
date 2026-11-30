"use client";

import { createColumnHelper } from "@tanstack/react-table";
import {
  DataTableColumnHeader,
  createCreatedAtColumn,
  createIdColumn,
  createNameColumn,
  createSelectColumn,
  createUpdatedAtColumn,
  createFullActionsColumn,
  createCopyActionsColumn,
  type DataTableFeatures,
} from "@/components/data-table";
import { RoleBadge } from "@/components/role-badge";
import { AtIcon, SecurityCheckIcon } from "@hugeicons/core-free-icons";
import { type User } from "./types";

export interface UsersTableMeta {
  currentUserId?: number;
  onEditUser: (user: User) => void;
  onDeleteUser: (user: User) => void;
}

const columnHelper = createColumnHelper<DataTableFeatures, User>();

export function getColumns(options: {
  showRole: boolean;
  entityLabel: string;
  canManage: boolean;
}) {
  const { showRole, entityLabel, canManage } = options;

  const allColumns = [
    ...(canManage ? [createSelectColumn(columnHelper)] : []),
    createIdColumn(columnHelper),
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
    ...(showRole
      ? [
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
        ]
      : []),
    createCreatedAtColumn(columnHelper),
    createUpdatedAtColumn(columnHelper),
    canManage
      ? createFullActionsColumn(columnHelper, ({ row, table }) => {
          const user = row.original;
          const meta = table.options.meta as UsersTableMeta;
          const isSelf = meta.currentUserId === user.id;

          return {
            copyText: user.username,
            copyLabel: "Copy Username",
            onEdit: () => meta.onEditUser(user),
            editLabel: `Edit ${entityLabel}`,
            onDelete: () => meta.onDeleteUser(user),
            deleteLabel: `Delete ${entityLabel}`,
            disableDelete: isSelf,
          };
        })
      : createCopyActionsColumn(columnHelper, ({ row }) => ({
          copyText: row.original.username,
          copyLabel: "Copy Username",
        })),
  ];

  return columnHelper.columns(allColumns);
}
