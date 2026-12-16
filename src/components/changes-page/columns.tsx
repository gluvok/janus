import { type ColumnDef } from "@tanstack/react-table";
import {
  DataTableColumnHeader,
  createMenuActionsColumn,
  EditableRowActions,
  createIdColumn,
  createTimestampColumn,
  type DataTableFeatures,
  type RowDetailsButtonProps,
} from "@/components/data-table";
import {
  createCenterIdColumn,
  createCenterNameColumn,
  createPersonColumn,
  createUserIdColumn,
} from "@/components/records/columns/reference-columns";
import {
  entryColumn,
  helper,
  newWeighmentColumn,
  plateColumn,
  weighmentColumn,
} from "./record-columns";
import { ChangeActionBadge } from "@/components/badges/change-action-badge";
import { EntryTypeBadge } from "@/components/badges/weighment-type-badge";
import { RoleBadge } from "@/components/badges/role-badge";
import { appIcons } from "@/lib/icons";
import {
  Building02Icon,
  Layers01Icon,
  NoteIcon,
  SecurityCheckIcon,
  UserEdit01Icon,
} from "@hugeicons/core-free-icons";
import { ChangeDetails } from "./change-details";
import type { Changes } from "@/schemas/changes";

const CENTER_KEYS = { name: "center_name", id: "center_id" } as const;

function actorOf(change: Changes) {
  return {
    id: change.actor_id,
    name: change.actor_name,
    username: change.actor_username,
    role: change.actor_role,
  };
}

/** The change's details dialog, shared by its ID cell and its eye button. */
function changeDetailsProps(change: Changes): RowDetailsButtonProps {
  return {
    title: `Change #${change.id}`,
    icon: appIcons.changes,
    renderDetails: () => <ChangeDetails change={change} />,
  };
}

export const changesColumns: ColumnDef<DataTableFeatures, Changes, any>[] = [
  createIdColumn(helper, ({ row }) => changeDetailsProps(row.original)),
  helper.accessor((row) => row.action, {
    id: "action",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Action" icon={appIcons.changes} />
    ),
    cell: ({ row }) => <ChangeActionBadge action={row.original.action} />,
    meta: { title: "Action", icon: appIcons.changes },
  }),
  entryColumn,
  weighmentColumn,
  newWeighmentColumn,
  plateColumn("old_vehicle_number", "Old Vehicle No."),
  plateColumn("new_vehicle_number", "New Vehicle No."),
  helper.accessor((row) => row.entry_type, {
    id: "entry_type",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Entry Type" icon={Layers01Icon} />
    ),
    cell: ({ row }) => <EntryTypeBadge type={row.original.entry_type} />,
    meta: { title: "Entry Type", icon: Layers01Icon },
  }),
  createCenterNameColumn(helper, CENTER_KEYS, "Center", Building02Icon),
  createCenterIdColumn(helper, CENTER_KEYS, "Center ID", Building02Icon),
  helper.accessor((row) => row.reason, {
    id: "reason",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Reason" icon={NoteIcon} />
    ),
    cell: ({ row }) => (
      <span className="block max-w-64 truncate text-xs text-foreground" title={row.original.reason}>
        {row.original.reason}
      </span>
    ),
    meta: { title: "Reason", icon: NoteIcon },
  }),
  createPersonColumn(
    helper,
    { id: "actor_name", title: "Changed By", icon: UserEdit01Icon },
    actorOf,
  ),
  createUserIdColumn(
    helper,
    { id: "actor_id", title: "Changed By ID", icon: UserEdit01Icon },
    actorOf,
  ),
  helper.accessor((row) => row.actor_role, {
    id: "actor_role",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Changed By Role" icon={SecurityCheckIcon} />
    ),
    cell: ({ row }) => <RoleBadge role={row.original.actor_role} />,
    meta: { title: "Changed By Role", icon: SecurityCheckIcon },
  }),
  createTimestampColumn(helper, "created_at", "Changed At"),
  createMenuActionsColumn(helper, EditableRowActions, ({ row }) => {
    const details = changeDetailsProps(row.original);
    return {
      detailsTitle: details.title,
      detailsIcon: details.icon,
      renderDetails: details.renderDetails,
      copyText: row.original.reason,
      copyLabel: "Copy Reason",
    };
  }),
];
