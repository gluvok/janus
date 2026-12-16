import { appIcons } from "@/lib/icons";
import { createColumnHelper } from "@tanstack/react-table";
import {
  DataTableColumnHeader,
  DEFAULT_COLUMN_METADATA,
  DetailsCellButton,
  createTimestampColumn,
  createNameColumn,
  createSelectColumn,
  createMenuActionsColumn,
  FullRowActions,
  type DataTableFeatures,
} from "@/components/data-table";
import { RoleBadge } from "@/components/badges/role-badge";
import { getUserDeleteBlockedReason, getUserRowPermissions } from "@/lib/rbac";
import { AtIcon, SecurityCheckIcon } from "@hugeicons/core-free-icons";
import { type User, type UserRow } from "@/schemas/users";
import { UserDetails } from "./user-details";

export interface UsersTableMeta {
  currentUser?: { id: string; role: User["role"] } | null;
  onEditUser: (user: User) => void;
  onDeleteUser: (user: UserRow) => void;
}

const columnHelper = createColumnHelper<DataTableFeatures, UserRow>();

/** Shown for a user: ids are UUIDs, so the table shows their first block (details show all). */
const shortId = (id: string) => id.split("-")[0];
const detailsTitle = (user: UserRow) => `User @${user.username}`;

// createIdColumn takes numeric ids; user ids are text UUIDs, so this table has its own.
const idColumn = columnHelper.accessor("id", {
  header: ({ column }) => (
    <DataTableColumnHeader
      column={column}
      title={DEFAULT_COLUMN_METADATA.id.label}
      icon={DEFAULT_COLUMN_METADATA.id.icon}
    />
  ),
  cell: ({ row }) => (
    <DetailsCellButton
      title={detailsTitle(row.original)}
      icon={appIcons.users}
      compact
      renderDetails={() => <UserDetails user={row.original} />}
    >
      {shortId(row.original.id)}
    </DetailsCellButton>
  ),
  meta: { title: DEFAULT_COLUMN_METADATA.id.label, icon: DEFAULT_COLUMN_METADATA.id.icon },
});

export function getColumns({ canManage }: { canManage: boolean }) {
  const allColumns = [
    ...(canManage ? [createSelectColumn(columnHelper)] : []),
    idColumn,
    columnHelper.accessor("username", {
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Username" icon={AtIcon} />
      ),
      cell: ({ row }) => (
        <span className="font-mono text-xs font-medium text-foreground">
          {row.original.username}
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
      cell: ({ row }) => <RoleBadge role={row.original.role} />,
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
        detailsTitle: detailsTitle(user),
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
