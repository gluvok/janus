"use client";

import { appIcons } from "@/lib/icons";
import { createColumnHelper } from "@tanstack/react-table";
import {
  createTimestampColumn,
  createIdColumn,
  createNameColumn,
  createMenuActionsColumn,
  EditableRowActions,
  type DataTableFeatures,
  type RowDetailsButtonProps,
} from "@/components/data-table";
import { type Center } from "@/lib/schemas/centers";
import { CenterDetails } from "./center-details";

export interface CentersTableMeta {
  onEditCenter?: (center: Center) => void;
}

const columnHelper = createColumnHelper<DataTableFeatures, Center>();

/** The center's details dialog, shared by its ID cell and its eye button. */
function centerDetailsProps(center: Center): RowDetailsButtonProps {
  return {
    title: `Center #${center.id}`,
    icon: appIcons.centers,
    compact: true,
    renderDetails: () => <CenterDetails center={center} />,
  };
}

export const columns = columnHelper.columns([
  createIdColumn(columnHelper, ({ row }) => centerDetailsProps(row.original)),
  createNameColumn(columnHelper),
  createTimestampColumn(columnHelper, "created_at"),
  createTimestampColumn(columnHelper, "updated_at"),
  createMenuActionsColumn(columnHelper, EditableRowActions, ({ row, table }) => {
    const center = row.original;
    const onEditCenter = (table.options.meta as CentersTableMeta).onEditCenter;

    return {
      details: centerDetailsProps(center),
      copyText: center.name,
      copyLabel: "Copy Center Name",
      onEdit: onEditCenter ? () => onEditCenter(center) : undefined,
      editLabel: "Edit Center",
    };
  }),
]);
