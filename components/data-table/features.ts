import {
  columnVisibilityFeature,
  metaHelper,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  tableFeatures,
} from "@tanstack/react-table";
import type { AppIcon } from "@/lib/icons";

interface DataTableColumnMeta {
  title?: string;
  icon?: AppIcon;
}

export const features = tableFeatures({
  columnVisibilityFeature,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  columnMeta: metaHelper<DataTableColumnMeta>(),
});

export type DataTableFeatures = typeof features;

/**
 * The `meta` a table's columns read. `useDataTable` can't check that it was passed, so columns
 * used in a table without it say so instead of failing on whichever field they read first.
 */
export function tableMetaOf<TMeta>(table: { options: { meta?: unknown } }): TMeta {
  if (!table.options.meta) {
    throw new Error("These columns read `meta`: pass it to the table that uses them.");
  }
  return table.options.meta as TMeta;
}

/** A column's title and icon from its meta; a column without a title is named after its id. */
export function columnDisplay(columnId: string, meta: DataTableColumnMeta | undefined) {
  return { title: meta?.title ?? columnId.replace(/_/g, " "), icon: meta?.icon };
}
