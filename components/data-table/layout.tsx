"use client";

import type { ReactNode } from "react";
import type { RowData } from "@tanstack/react-table";
import type { UseDataTableReturn } from "@/hooks/data-table/use-data-table";
import { DataTableContent } from "./content";
import { DataTablePagination } from "./pagination";
import { DataTableToolbar, type DataTableFilterConfig } from "./toolbar/toolbar";

interface DataTableLayoutProps<TData extends RowData> {
  instance: UseDataTableReturn<TData>;
  searchPlaceholder: string;
  /** Buttons at the end of the toolbar. */
  actions?: ReactNode;
  filterConfigs?: DataTableFilterConfig[];
  /** True until the options behind `filterConfigs` first arrive. */
  filtersLoading?: boolean;
  /** Shown between the toolbar and the rows, e.g. a bulk actions bar. */
  bulkActions?: ReactNode;
  emptyMessage?: string;
  getRowClassName?: (row: TData) => string | undefined;
  /** Dialogs the page opens. */
  children?: ReactNode;
}

/** The page every table shares: toolbar, rows and pagination filling the space available. */
export function DataTableLayout<TData extends RowData>({
  instance,
  searchPlaceholder,
  actions,
  filterConfigs,
  filtersLoading = false,
  bulkActions,
  emptyMessage,
  getRowClassName,
  children,
}: DataTableLayoutProps<TData>) {
  // Rows wait for the filters the first time, so one spinner covers both and they show together.
  const loading = instance.loading || filtersLoading;
  return (
    <div className="flex flex-1 flex-col gap-2 min-w-0 min-h-0 h-full overflow-hidden p-1">
      <DataTableToolbar
        instance={instance}
        searchPlaceholder={searchPlaceholder}
        actions={actions}
        filterConfigs={filterConfigs}
        filtersLoading={filtersLoading}
      />
      {bulkActions}
      <DataTableContent
        table={instance.table}
        loading={loading}
        isRefreshing={instance.isRefreshing}
        error={instance.error}
        onRetry={instance.refresh}
        emptyMessage={emptyMessage}
        getRowClassName={getRowClassName}
      />
      <DataTablePagination table={instance.table} loading={loading || instance.isRefreshing} />
      {children}
    </div>
  );
}
