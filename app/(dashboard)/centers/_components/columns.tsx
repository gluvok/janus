"use client";

import { appIcons } from "@/lib/icons";
import { createColumnHelper } from "@tanstack/react-table";
import {
  createTimestampColumn,
  createIdColumn,
  createNameColumn,
  createSelectColumn,
  createEditableActionsColumn,
  type DataTableFeatures,
} from "@/components/data-table";
import { type Center } from "@/lib/schemas/centers";
import { CenterDetails } from "./center-details";

interface CentersTableMeta {
  onEditCenter?: (center: Center) => void;
}

const columnHelper = createColumnHelper<DataTableFeatures, Center>();

export const columns = columnHelper.columns([
  createSelectColumn(columnHelper),
  createIdColumn(columnHelper, ({ row }) => ({
    title: `Center #${row.original.id}`,
    icon: appIcons.centers,
    compact: true,
    renderDetails: () => <CenterDetails center={row.original} />,
  })),
  createNameColumn(columnHelper),
  createTimestampColumn(columnHelper, "created_at"),
  createTimestampColumn(columnHelper, "updated_at"),
  createEditableActionsColumn(columnHelper, ({ row, table }) => {
    const center = row.original;
    const onEditCenter = (table.options.meta as CentersTableMeta | undefined)?.onEditCenter;

    return {
      detailsTitle: `Center #${center.id}`,
      detailsIcon: appIcons.centers,
      detailsCompact: true,
      renderDetails: () => <CenterDetails center={center} />,
      copyText: center.name,
      copyLabel: "Copy Center Name",
      onEdit: onEditCenter ? () => onEditCenter(center) : undefined,
      editLabel: "Edit Center",
    };
  }),
]);
