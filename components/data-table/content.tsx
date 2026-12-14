"use client";

import type { ReactTable, RowData } from "@tanstack/react-table";
import { ErrorBoundary } from "react-error-boundary";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { LoadingState } from "@/components/data-table/loading-state";
import { Button } from "@/components/ui/button";
import { HugeiconsIcon } from "@hugeicons/react";
import { AlertCircleIcon, RefreshIcon, SearchVisualIcon } from "@hugeicons/core-free-icons";
import { cn } from "@/lib/utils";
import { type DataTableFeatures } from "./features";

/**
 * The actions column stays pinned so View and the row menu never scroll away. Its solid
 * background hides the columns that scroll under it, so the row's tint is painted over it again
 * from `--row-tint`.
 */
const PINNED_ACTIONS_CLASS =
  "sticky right-0 bg-card bg-[linear-gradient(var(--row-tint,transparent),var(--row-tint,transparent))] max-md:px-1.5 shadow-[-1px_0_0_var(--border)]";

/** A row's background, and the same colour as the tint of its pinned actions cell. */
const HOVER_ROW_CLASS =
  "hover:bg-muted/35 hover:[--row-tint:color-mix(in_oklab,var(--muted)_35%,transparent)] has-aria-expanded:[--row-tint:color-mix(in_oklab,var(--muted)_50%,transparent)] data-[state=selected]:[--row-tint:var(--muted)]";

/** Soft tint for rows whose record was changed after capture and is not void: plate corrected. */
export const EDITED_ROW_CLASS =
  "bg-warning/10 [--row-tint:color-mix(in_oklab,var(--warning)_10%,transparent)] hover:bg-warning/15 hover:[--row-tint:color-mix(in_oklab,var(--warning)_15%,transparent)]";

/** Subtle grey for void records: a muted background with the cells' content dimmed. */
export const VOID_ROW_CLASS =
  "bg-muted/50 [--row-tint:color-mix(in_oklab,var(--muted)_50%,transparent)] hover:bg-muted/60 hover:[--row-tint:color-mix(in_oklab,var(--muted)_60%,transparent)] [&>td>*]:opacity-60";

interface DataTableContentProps<TData extends RowData> {
  table: ReactTable<DataTableFeatures, TData>;
  loading?: boolean;
  /** A fetch is replacing rows that are already on screen. */
  isRefreshing?: boolean;
  error?: string | null;
  onRetry?: () => void;
  emptyMessage?: string;
  /** Extra classes for a body row, e.g. to tint records that were edited. */
  getRowClassName?: (row: TData) => string | undefined;
}

export function DataTableContent<TData extends RowData>({
  table,
  loading = false,
  isRefreshing = false,
  error = null,
  onRetry,
  emptyMessage = "No results found matching your filters.",
  getRowClassName,
}: DataTableContentProps<TData>) {
  if (loading) {
    return (
      <div className="flex flex-1 min-h-0 items-center justify-center">
        <LoadingState />
      </div>
    );
  }

  return (
    <div className="flex flex-1 min-h-0 flex-col justify-start">
      <div className="flex flex-col w-full h-fit max-h-full overflow-hidden rounded-lg border border-border/75 bg-card shadow-2xs">
        {error ? (
          <TableError message={error} onRetry={onRetry} isRefreshing={isRefreshing} />
        ) : (
          <ErrorBoundary
            // New rows are drawn again even after a failure.
            resetKeys={[table.options.data]}
            fallbackRender={({ resetErrorBoundary }) => (
              <TableError
                message="Couldn't show these rows."
                // Fetched again too: drawing the same rows again would only fail again.
                onRetry={() => {
                  onRetry?.();
                  resetErrorBoundary();
                }}
              />
            )}
          >
            <div
              aria-busy={isRefreshing}
              className={cn(
                "min-h-0 overflow-auto transition-opacity",
                // Rows of the previous page can't be acted on, but the table still scrolls.
                isRefreshing && "opacity-60 [&_tbody]:pointer-events-none",
              )}
            >
              <Table className="min-w-full w-max">
                <TableHeader className="chrome-translucent [--chrome-solid:var(--card)] sticky top-0 z-10 bg-card/95 backdrop-blur-xs shadow-2xs">
                  {table.getHeaderGroups().map((headerGroup) => (
                    <TableRow
                      key={headerGroup.id}
                      className="h-9 border-border/75 hover:bg-transparent"
                    >
                      {headerGroup.headers.map((header) => (
                        <TableHead
                          key={header.id}
                          className={cn(
                            "h-9 px-3.5 text-xs font-semibold text-foreground/90 bg-card/95",
                            header.column.id === "actions" && PINNED_ACTIONS_CLASS,
                          )}
                        >
                          {header.isPlaceholder ? null : <table.FlexRender header={header} />}
                        </TableHead>
                      ))}
                    </TableRow>
                  ))}
                </TableHeader>
                <TableBody>
                  {table.getRowModel().rows.length ? (
                    table.getRowModel().rows.map((row) => (
                      <TableRow
                        key={row.id}
                        data-state={row.getIsSelected() && "selected"}
                        className={cn(
                          "h-9 border-border/60 transition-colors",
                          HOVER_ROW_CLASS,
                          getRowClassName?.(row.original),
                        )}
                      >
                        {row.getVisibleCells().map((cell) => (
                          <TableCell
                            key={cell.id}
                            className={cn(
                              "px-3.5 py-1.5 text-xs",
                              cell.column.id === "actions" && PINNED_ACTIONS_CLASS,
                            )}
                          >
                            <table.FlexRender cell={cell} />
                          </TableCell>
                        ))}
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell
                        colSpan={table.getVisibleLeafColumns().length}
                        className="h-36 text-center text-xs text-muted-foreground"
                      >
                        <div className="flex flex-col items-center justify-center gap-2 py-8">
                          <HugeiconsIcon
                            icon={SearchVisualIcon}
                            className="size-5 text-muted-foreground/60"
                          />
                          <span>{emptyMessage}</span>
                        </div>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </ErrorBoundary>
        )}
      </div>
    </div>
  );
}

/** Fills the table's card when its rows couldn't be loaded or drawn. */
function TableError({
  message,
  onRetry,
  isRefreshing = false,
}: {
  message: string;
  onRetry?: () => void;
  isRefreshing?: boolean;
}) {
  return (
    <div className="flex items-center justify-center p-6">
      <div className="flex flex-col items-center justify-center gap-2 text-destructive">
        <HugeiconsIcon icon={AlertCircleIcon} className="size-5" />
        <span className="text-xs">{message}</span>
        {onRetry && (
          <Button
            variant="outline"
            size="sm"
            onClick={onRetry}
            disabled={isRefreshing}
            className="mt-1 gap-1.5"
          >
            <HugeiconsIcon
              icon={RefreshIcon}
              className={cn("size-3.5", isRefreshing && "animate-spin")}
              data-icon="inline-start"
            />
            Try again
          </Button>
        )}
      </div>
    </div>
  );
}
