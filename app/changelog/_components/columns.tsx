"use client";

import { createColumnHelper, type ColumnDef } from "@tanstack/react-table";
import { Badge } from "@/components/ui/badge";
import {
  DataTableColumnHeader,
  createEditableActionsColumn,
  createIdColumn,
  DetailsCellButton,
  type DataTableFeatures,
  type RowDetailsButtonProps,
} from "@/components/data-table";
import {
  CenterReferenceDetails,
  UserReferenceDetails,
} from "@/components/record-details/reference-details";
import { EntryDetails } from "@/components/records/details/entry-details";
import { WeighmentDetails } from "@/components/records/details/weighment-details";
import { ChangelogActionBadge } from "@/components/badges/changelog-action-badge";
import { EntryTypeBadge } from "@/components/badges/weighment-type-badge";
import { RoleBadge } from "@/components/badges/role-badge";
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
import type { Changelog } from "@/lib/schemas/changelog";
import { isManualEntry } from "@/lib/schemas/entries";
import { isManualWeighment } from "@/lib/schemas/weighments";

const helper = createColumnHelper<DataTableFeatures, Changelog>();

/** The change's details dialog, shared by its ID cell and its eye button. */
function changeDetailsProps(change: Changelog): RowDetailsButtonProps {
  return {
    title: `Change #${change.id}`,
    icon: appIcons.changelog,
    renderDetails: () => <ChangelogDetails change={change} />,
  };
}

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
  createIdColumn(helper, ({ row }) => changeDetailsProps(row.original)),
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
    cell: ({ row }) => {
      const { entry } = row.original;
      return (
        <DetailsCellButton
          variant="pill"
          title={`Entry #${entry.id}`}
          icon={appIcons.entries}
          renderDetails={() => (
            <EntryDetails entry={entry} mode={isManualEntry(entry) ? "manual" : "automatic"} />
          )}
        >
          #{entry.id}
        </DetailsCellButton>
      );
    },
    meta: { title: "Entry", icon: appIcons.entries },
  }),
  helper.accessor((row) => row.weighment_id, {
    id: "weighment_id",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Weighment" icon={appIcons.weighments} />
    ),
    cell: ({ row }) => {
      const { weighment_id: weighmentId, entry } = row.original;
      if (weighmentId === null) {
        return <span className="text-2xs text-muted-foreground">Unlinked</span>;
      }
      // An entry is in one weighment at most, so a different one means this one is gone.
      const weighment = entry.weighment?.id === weighmentId ? entry.weighment : null;
      if (weighment === null) {
        return (
          <Badge
            variant="outline"
            className="font-mono text-2xs font-normal text-muted-foreground"
            title="This weighment no longer exists: its entries were paired again"
          >
            #{weighmentId}
          </Badge>
        );
      }
      return (
        <DetailsCellButton
          variant="pill"
          title={`Weighment #${weighment.id}`}
          icon={appIcons.weighments}
          renderDetails={() => (
            <WeighmentDetails
              weighment={weighment}
              mode={isManualWeighment(weighment) ? "manual" : "automatic"}
            />
          )}
        >
          #{weighment.id}
        </DetailsCellButton>
      );
    },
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
      <DetailsCellButton
        title={`Center #${row.original.center_id}`}
        icon={appIcons.centers}
        compact
        renderDetails={() => (
          <CenterReferenceDetails id={row.original.center_id} name={row.original.center_name} />
        )}
      >
        #{row.original.center_id}
      </DetailsCellButton>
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
      <DetailsCellButton
        title={`User #${row.original.actor_id}`}
        icon={appIcons.users}
        compact
        renderDetails={() => (
          <UserReferenceDetails
            id={row.original.actor_id}
            name={row.original.actor_name}
            username={row.original.actor_username}
            role={row.original.actor_role}
          />
        )}
      >
        #{row.original.actor_id}
      </DetailsCellButton>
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
    renderDetails: changeDetailsProps(row.original).renderDetails,
    copyText: row.original.reason,
    copyLabel: "Copy Reason",
  })),
];
