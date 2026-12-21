"use client";

import {
  createMenuActionsColumn,
  EditableRowActions,
  createIdColumn,
  createTimestampColumn,
  type RowDetailsButtonProps,
} from "@/components/data-table";
import { columnLabel } from "@/components/data-table/columns/column-metadata";
import {
  CENTER_KEYS,
  createCenterIdColumn,
  createCenterNameColumn,
  createPersonColumn,
  createRoleColumn,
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
import { appIcons } from "@/lib/icons";
import { ChangeDetails } from "./change-details";
import type { Changes } from "@/lib/schemas/changes";
import { userReference } from "@/lib/schemas/users";

const actorOf = (change: Changes) => userReference(change, "actor");

/** The change's details dialog, shared by its ID cell and its eye button. */
function changeDetailsProps(change: Changes): RowDetailsButtonProps {
  return {
    title: `Change #${change.id}`,
    icon: appIcons.changes,
    renderDetails: () => <ChangeDetails change={change} />,
  };
}

export const changesColumns = helper.columns([
  createIdColumn(helper, ({ row }) => changeDetailsProps(row.original)),
  helper.accessor((row) => row.action, {
    ...columnLabel("action"),
    cell: ({ row }) => <ChangeActionBadge action={row.original.action} />,
  }),
  entryColumn,
  weighmentColumn,
  newWeighmentColumn,
  plateColumn("old_vehicle_number"),
  plateColumn("new_vehicle_number"),
  helper.accessor((row) => row.entry_type, {
    ...columnLabel("entry_type"),
    cell: ({ row }) => <EntryTypeBadge type={row.original.entry_type} />,
  }),
  createCenterNameColumn(helper, CENTER_KEYS),
  createCenterIdColumn(helper, CENTER_KEYS),
  helper.accessor((row) => row.reason, {
    ...columnLabel("reason"),
    cell: ({ row }) => (
      <span className="block max-w-64 truncate text-xs text-foreground" title={row.original.reason}>
        {row.original.reason}
      </span>
    ),
  }),
  createPersonColumn(helper, "actor_name", actorOf),
  createUserIdColumn(helper, "actor_id", actorOf),
  createRoleColumn(helper, "actor_role", actorOf),
  createTimestampColumn(helper, "created_at", "Changed At"),
  createMenuActionsColumn(helper, EditableRowActions, ({ row }) => ({
    details: changeDetailsProps(row.original),
    copyText: row.original.reason,
    copyLabel: "Copy Reason",
  })),
]);
