"use client";

import type { ReactTable, RowData } from "@tanstack/react-table";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { LoadingState } from "@/components/loading-state";
import { Button } from "@/components/ui/button";
import { HugeiconsIcon } from "@hugeicons/react";
import { AlertCircleIcon, RefreshIcon, SearchVisualIcon } from "@hugeicons/core-free-icons";
import { cn } from "@/lib/utils";
import { type DataTableFeatures } from "./features";

/** On phones the actions column stays pinned so View and the row menu never scroll away. */
const PINNED_ACTIONS_CLASS =
  "max-md:sticky max-md:right-0 max-md:bg-card max-md:px-1.5 max-md:shadow-[-1px_0_0_var(--border)]";

/** Columns whose label has the word ID are centred, header and cells. */
function isIdColumn(title: string | undefined): boolean {
  return title !== undefined && /\bID\b/.test(title);
}

/** Soft tint for rows whose record was changed after capture and is not void: plate corrected. */
export const EDITED_ROW_CLASS = "bg-warning/10 hover:bg-warning/15";

/** Subtle grey for void records: a muted background with the cells' content dimmed. */
export const VOID_ROW_CLASS = "bg-muted/50 hover:bg-muted/60 [&>td>*]:opacity-60";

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
          <div className="flex items-center justify-center p-6">
            <div className="flex flex-col items-center justify-center gap-2 text-destructive">
              <HugeiconsIcon icon={AlertCircleIcon} className="size-5" />
              <span className="text-xs">{error}</span>
              {onRetry && (
                <Button variant="outline" size="sm" onClick={onRetry} className="mt-1 gap-1.5">
                  <HugeiconsIcon icon={RefreshIcon} className="size-3.5" data-icon="inline-start" />
                  Try again
                </Button>
              )}
            </div>
          </div>
        ) : (
          <div
            aria-busy={isRefreshing}
            className={cn(
              "min-h-0 overflow-auto transition-opacity",
              // Rows of the previous page can't be acted on, but the table still scrolls.
              isRefreshing && "opacity-60 [&_tbody]:pointer-events-none",
            )}
          >
            <Table className="min-w-full w-max">
              <TableHeader className="sticky top-0 z-10 bg-card/95 backdrop-blur-xs shadow-2xs">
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
                          isIdColumn(header.column.columnDef.meta?.title) &&
                            "*:justify-center *:*:ml-0",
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
                        "h-9 border-border/60 hover:bg-muted/35 transition-colors",
                        getRowClassName?.(row.original),
                      )}
                    >
                      {row.getVisibleCells().map((cell) => (
                        <TableCell
                          key={cell.id}
                          className={cn(
                            "px-3.5 py-1.5 text-xs",
                            cell.column.id === "actions" && PINNED_ACTIONS_CLASS,
                            isIdColumn(cell.column.columnDef.meta?.title) && "text-center",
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
        )}
      </div>
    </div>
  );
}
