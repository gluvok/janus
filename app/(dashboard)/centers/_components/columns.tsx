"use client";

import { Edit01Icon, Key01Icon } from "@hugeicons/core-free-icons";
import { appIcons } from "@/lib/icons";
import { createColumnHelper } from "@tanstack/react-table";
import {
  createTimestampColumn,
  createIdColumn,
  createNameColumn,
  createRowActionsColumn,
  tableMetaOf,
  type DataTableFeatures,
  type RowDetailsButtonProps,
} from "@/components/data-table";
import { type Center } from "@/lib/schemas/centers";
import { CenterDetails } from "./center-details";

export interface CentersTableMeta {
  onEditCenter?: (center: Center) => void;
  onRegenerateKey?: (center: Center) => void;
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
  createRowActionsColumn(columnHelper, ({ row, table }) => {
    const center = row.original;
    const { onEditCenter, onRegenerateKey } = tableMetaOf<CentersTableMeta>(table);

    return {
      details: centerDetailsProps(center),
      copyText: center.name,
      copyLabel: "Center Name",
      actions: [
        onEditCenter && {
          key: "edit",
          icon: Edit01Icon,
          label: "Edit Center",
          onClick: () => onEditCenter(center),
        },
        onRegenerateKey && {
          key: "regenerate-key",
          icon: Key01Icon,
          label: "Regenerate Key",
          onClick: () => onRegenerateKey(center),
        },
      ],
    };
  }),
]);
