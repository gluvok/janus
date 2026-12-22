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

/** A column's title and icon from its meta; a column without a title is named after its id. */
export function columnDisplay(columnId: string, meta: DataTableColumnMeta | undefined) {
  return { title: meta?.title ?? columnId.replace(/_/g, " "), icon: meta?.icon };
}
