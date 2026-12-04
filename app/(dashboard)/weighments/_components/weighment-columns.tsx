"use client";

import { createColumnHelper, type ColumnDef } from "@tanstack/react-table";
import {
  DataTableColumnHeader,
  DetailsCellButton,
  type DataTableFeatures,
} from "@/components/data-table";
import { RoleBadge } from "@/components/badges/role-badge";
import { EntryDetails } from "@/components/records/details/entry-details";
import { KgCell } from "@/components/records/columns/cells";
import { AtIcon, SecurityCheckIcon, WeightScale01Icon } from "@hugeicons/core-free-icons";
import { appIcons, type AppIcon } from "@/lib/icons";
import type { UserRole } from "@/lib/schemas/users";
import { isManualWeighment, type Weighment } from "@/lib/schemas/weighments";
import { formatDateTime } from "@/lib/utils";
import { entryFromWeighment } from "./entry-from-weighment";

export const helper = createColumnHelper<DataTableFeatures, Weighment>();

export function createWeightColumn(
  id: "net" | "gross" | "tare",
  title: string,
  icon: AppIcon,
  emphasis = false,
): ColumnDef<DataTableFeatures, Weighment, number> {
  return helper.accessor((row) => row[id], {
    id,
    header: ({ column }) => <DataTableColumnHeader column={column} title={title} icon={icon} />,
    cell: ({ row }) => <KgCell value={row.original[id]} emphasis={emphasis} />,
    meta: { title, icon },
  });
}

/** When an entry was captured, with that entry's id beside it. */
export function createTimeColumn(
  id: "in_time" | "out_time",
  entryIdField: "in_entry_id" | "out_entry_id",
  title: string,
  icon: AppIcon,
): ColumnDef<DataTableFeatures, Weighment, string> {
  return helper.accessor((row) => row[id], {
    id,
    header: ({ column }) => <DataTableColumnHeader column={column} title={title} icon={icon} />,
    cell: ({ row }) => (
      <div className="flex items-baseline gap-1.5 whitespace-nowrap text-xs">
        <span className="text-muted-foreground">{formatDateTime(row.original[id])}</span>
        <span className="font-mono text-2xs text-muted-foreground/75">
          #{row.original[entryIdField]}
        </span>
      </div>
    ),
    meta: { title, icon },
  });
}

/** One of the weighment's two entries, opening that entry's details. */
export function createEntryIdColumn(
  direction: "in" | "out",
  title: string,
): ColumnDef<DataTableFeatures, Weighment, number> {
  const id = `${direction}_entry_id` as const;
  return helper.accessor((row) => row[id], {
    id,
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title={title} icon={WeightScale01Icon} />
    ),
    cell: ({ row }) => (
      <DetailsCellButton
        title={`Entry #${row.original[id]}`}
        icon={appIcons.entries}
        renderDetails={() => (
          <EntryDetails
            entry={entryFromWeighment(row.original, direction)}
            mode={isManualWeighment(row.original) ? "manual" : "automatic"}
          />
        )}
      >
        {row.original[id]}
      </DetailsCellButton>
    ),
    meta: { title, icon: WeightScale01Icon },
  });
}

export function createCreatorUsernameColumn(
  id: "in_creator_username" | "out_creator_username",
  title: string,
): ColumnDef<DataTableFeatures, Weighment, string> {
  return helper.accessor((row) => (isManualWeighment(row) ? row[id] : ""), {
    id,
    header: ({ column }) => <DataTableColumnHeader column={column} title={title} icon={AtIcon} />,
    cell: ({ row }) => {
      const record = row.original;
      if (!isManualWeighment(record)) return null;
      return <span className="font-mono text-xs font-medium text-foreground">{record[id]}</span>;
    },
    meta: { title, icon: AtIcon },
  });
}

export function createCreatorRoleColumn(
  id: "in_creator_role" | "out_creator_role",
  title: string,
): ColumnDef<DataTableFeatures, Weighment, UserRole | undefined> {
  return helper.accessor((row) => (isManualWeighment(row) ? row[id] : undefined), {
    id,
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title={title} icon={SecurityCheckIcon} />
    ),
    cell: ({ row }) => {
      const record = row.original;
      if (!isManualWeighment(record)) return null;
      return <RoleBadge role={record[id]} />;
    },
    meta: { title, icon: SecurityCheckIcon },
  });
}
