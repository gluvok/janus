"use client";

import { createColumnHelper, type ColumnDef } from "@tanstack/react-table";
import { Badge } from "@/components/ui/badge";
import {
  DataTableColumnHeader,
  createEditableActionsColumn,
  createIdColumn,
  type DataTableFeatures,
} from "@/components/data-table";
import { ChangelogActionBadge } from "@/components/changelog-dialog";
import { EntryTypeBadge } from "@/components/weighment-type-badge";
import { RoleBadge } from "@/components/role-badge";
import { appIcons } from "@/lib/icons";
import { formatDateTime } from "@/lib/utils";
import {
  Building02Icon,
  Calendar01Icon,
  Layers01Icon,
  NoteIcon,
  SecurityCheckIcon,
  TruckIcon,
  UserEdit01Icon,
} from "@hugeicons/core-free-icons";
import { ChangelogDetails } from "./changelog-details";
import type { Changelog } from "./types";

const helper = createColumnHelper<DataTableFeatures, Changelog>();

/**
 * A plate before or after a correction. Voids don't change the plate, so their rows show the
 * entry's plate greyed out in both columns.
 */
function plateColumn(id: "old_vehicle_number" | "new_vehicle_number", title: string) {
  return helper.accessor((row) => row[id], {
    id,
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title={title} icon={TruckIcon} />
    ),
    cell: ({ row }) =>
      row.original[id] === null ? (
        <span
          className="font-mono text-xs text-muted-foreground"
          title="Not changed: voids keep the plate"
        >
          {row.original.vehicle_number}
        </span>
      ) : (
        <span
          className={
            id === "old_vehicle_number"
              ? "font-mono text-xs text-muted-foreground line-through"
              : "font-mono text-xs font-semibold text-foreground"
          }
        >
          {row.original[id]}
        </span>
      ),
    meta: { title, icon: TruckIcon },
  });
}

export const changelogColumns: ColumnDef<DataTableFeatures, Changelog, any>[] = [
  createIdColumn(helper),
  helper.accessor((row) => row.action, {
    id: "action",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Action" icon={appIcons.changelog} />
    ),
    cell: ({ row }) => <ChangelogActionBadge action={row.original.action} />,
    meta: { title: "Action", icon: appIcons.changelog },
  }),
  helper.accessor((row) => row.entry_id, {
    id: "entry_id",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Entry" icon={appIcons.entries} />
    ),
    cell: ({ row }) => (
      <Badge variant="outline" className="font-mono text-2xs font-normal">
        #{row.original.entry_id}
      </Badge>
    ),
    meta: { title: "Entry", icon: appIcons.entries },
  }),
  helper.accessor((row) => row.weighment_id, {
    id: "weighment_id",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Weighment" icon={appIcons.weighments} />
    ),
    cell: ({ row }) =>
      row.original.weighment_id !== null ? (
        <Badge variant="outline" className="font-mono text-2xs font-normal">
          #{row.original.weighment_id}
        </Badge>
      ) : (
        <span className="text-2xs text-muted-foreground">Unlinked</span>
      ),
    meta: { title: "Weighment", icon: appIcons.weighments },
  }),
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
  helper.accessor((row) => row.center_name, {
    id: "center_name",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Center" icon={Building02Icon} />
    ),
    cell: ({ row }) => (
      <Badge variant="secondary" className="text-xs font-normal">
        <span className="font-mono text-muted-foreground">#{row.original.center_id}</span>
        <span>{row.original.center_name}</span>
      </Badge>
    ),
    meta: { title: "Center", icon: Building02Icon },
  }),
  helper.accessor((row) => row.center_id, {
    id: "center_id",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Center ID" icon={Building02Icon} />
    ),
    cell: ({ row }) => (
      <span className="font-mono text-xs text-muted-foreground">#{row.original.center_id}</span>
    ),
    meta: { title: "Center ID", icon: Building02Icon },
  }),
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
  helper.accessor((row) => row.actor_name, {
    id: "actor_name",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Changed By" icon={UserEdit01Icon} />
    ),
    cell: ({ row }) => (
      <div className="flex items-center gap-1.5 whitespace-nowrap text-xs">
        <span className="font-mono text-muted-foreground">#{row.original.actor_id}</span>
        <span className="font-medium text-foreground">{row.original.actor_name}</span>
      </div>
    ),
    meta: { title: "Changed By", icon: UserEdit01Icon },
  }),
  helper.accessor((row) => row.actor_id, {
    id: "actor_id",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Changed By ID" icon={UserEdit01Icon} />
    ),
    cell: ({ row }) => (
      <span className="font-mono text-xs text-muted-foreground">#{row.original.actor_id}</span>
    ),
    meta: { title: "Changed By ID", icon: UserEdit01Icon },
  }),
  helper.accessor((row) => row.actor_role, {
    id: "actor_role",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Changed By Role" icon={SecurityCheckIcon} />
    ),
    cell: ({ row }) => <RoleBadge role={row.original.actor_role} />,
    meta: { title: "Changed By Role", icon: SecurityCheckIcon },
  }),
  helper.accessor((row) => row.created_at, {
    id: "created_at",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Changed At" icon={Calendar01Icon} />
    ),
    cell: ({ row }) => (
      <span className="text-xs text-muted-foreground whitespace-nowrap">
        {formatDateTime(row.original.created_at)}
      </span>
    ),
    meta: { title: "Changed At", icon: Calendar01Icon },
  }),
  createEditableActionsColumn<Changelog>(helper, ({ row }) => ({
    detailsTitle: `Change #${row.original.id}`,
    detailsIcon: appIcons.changelog,
    renderDetails: () => <ChangelogDetails change={row.original} />,
    copyText: row.original.reason,
    copyLabel: "Copy Reason",
  })),
];
