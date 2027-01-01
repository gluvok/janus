"use client";

import type { ReactTable, RowData } from "@tanstack/react-table";
import { ErrorBoundary } from "react-error-boundary";
import { LoadingState } from "./loading-state";
import type { DataTableFeatures } from "./features";
import { focusInTable } from "./focus";
import { RetryError } from "./retry-error";
import { DataTableGrid } from "./table-grid";

interface DataTableContentProps<TData extends RowData> {
  table: ReactTable<DataTableFeatures, TData>;
  label: string;
  loading?: boolean;
  /** A fetch is replacing rows that are already on screen. */
  isRefreshing?: boolean;
  error?: string | null;
  onRetry?: () => void;
  emptyMessage: string;
  /** Extra classes for a body row, e.g. to tint records that were edited. */
  getRowClassName?: (row: TData) => string | undefined;
}

/** Try Again goes away once the rows are back, so the focus it had moves on to them. */
function passFocusToRows(error: HTMLDivElement) {
  const region = error.parentElement;
  return () => {
    if (!region || !error.contains(document.activeElement)) return;
    // The rows are drawn in the same commit that takes the error away.
    queueMicrotask(() => focusInTable(region, "rows"));
  };
}

export function DataTableContent<TData extends RowData>({
  table,
  label,
  loading = false,
  isRefreshing = false,
  error = null,
  onRetry,
  emptyMessage,
  getRowClassName,
}: DataTableContentProps<TData>) {
  if (loading) return <LoadingState />;

  return (
    <div className="flex flex-1 min-h-0 flex-col justify-start">
      <div className="flex flex-col w-full h-fit max-h-full overflow-hidden rounded-lg border border-border/75 bg-card shadow-2xs">
        {error ? (
          <div ref={passFocusToRows}>
            <RetryError
              message={error}
              onRetry={onRetry}
              isRetrying={isRefreshing}
              className="p-6"
            />
          </div>
        ) : (
          <ErrorBoundary
            // New rows are drawn again even after a failure.
            resetKeys={[table.options.data]}
            fallbackRender={({ resetErrorBoundary }) => (
              <div ref={passFocusToRows}>
                <RetryError
                  className="p-6"
                  message="Couldn’t show these rows."
                  // Fetched again too: drawing the same rows again would only fail again.
                  onRetry={() => {
                    onRetry?.();
                    resetErrorBoundary();
                  }}
                />
              </div>
            )}
          >
            <DataTableGrid
              table={table}
              label={label}
              isRefreshing={isRefreshing}
              emptyMessage={emptyMessage}
              getRowClassName={getRowClassName}
            />
          </ErrorBoundary>
        )}
      </div>
    </div>
  );
}
