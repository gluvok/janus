"use client";

import type { ReactNode } from "react";
import type { RowData } from "@tanstack/react-table";
import type { UseDataTableReturn } from "@/hooks/data-table/use-data-table";
import { DataTableContent } from "./content";
import { DataTablePagination } from "./pagination";
import { DataTableToolbar, type DataTableFilterConfig } from "./toolbar/toolbar";

interface DataTableLayoutProps<TData extends RowData> {
  instance: UseDataTableReturn<TData>;
  /** Names the table for screen readers, e.g. "Weighments". */
  label: string;
  /** Buttons at the end of the toolbar. */
  actions?: ReactNode;
  filterConfigs?: DataTableFilterConfig[];
  /** True until the options behind `filterConfigs` first arrive. */
  filtersLoading?: boolean;
  /** Shown under the rows, so ticking a row never moves the rows, e.g. a bulk actions bar. */
  bulkActions?: ReactNode;
  /** Shown when there are no records at all, not when a search or filter matched none. */
  emptyMessage?: string;
  getRowClassName?: (row: TData) => string | undefined;
  /** Dialogs the page opens. */
  children?: ReactNode;
}

/** The page every table shares: toolbar, rows and pagination filling the space available. */
export function DataTableLayout<TData extends RowData>({
  instance,
  label,
  actions,
  filterConfigs,
  filtersLoading = false,
  bulkActions,
  emptyMessage = "No records yet.",
  getRowClassName,
  children,
}: DataTableLayoutProps<TData>) {
  // Rows wait for the filters the first time, so one spinner covers both and they show together.
  const loading = instance.loading || filtersLoading;
  return (
    <div
      data-table-page=""
      className="flex flex-1 flex-col gap-2 min-w-0 min-h-0 h-full overflow-hidden p-1"
    >
      <DataTableToolbar
        instance={instance}
        actions={actions}
        filterConfigs={filterConfigs}
        filtersLoading={filtersLoading}
      />
      <DataTableContent
        table={instance.table}
        label={label}
        loading={loading}
        isRefreshing={instance.isRefreshing}
        error={instance.error}
        onRetry={instance.refresh}
        emptyMessage={
          instance.hasNoRecords ? emptyMessage : "No results match your search or filters."
        }
        getRowClassName={getRowClassName}
      />
      {bulkActions}
      {!instance.error && (
        <DataTablePagination table={instance.table} loading={loading || instance.isRefreshing} />
      )}
      {children}
    </div>
  );
}
