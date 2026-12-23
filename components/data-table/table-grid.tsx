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
import { HugeiconsIcon } from "@hugeicons/react";
import { SearchVisualIcon } from "@hugeicons/core-free-icons";
import { cn } from "@/lib/utils";
import type { DataTableFeatures } from "./features";
import { HOVER_ROW_CLASS, PINNED_ACTIONS_CLASS } from "./row-classes";

/** The table's sticky header and its rows, or the empty message when there are none. */
export function DataTableGrid<TData extends RowData>({
  table,
  isRefreshing,
  emptyMessage,
  getRowClassName,
}: {
  table: ReactTable<DataTableFeatures, TData>;
  isRefreshing: boolean;
  emptyMessage: string;
  getRowClassName?: (row: TData) => string | undefined;
}) {
  const rows = table.getRowModel().rows;

  return (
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
            <TableRow key={headerGroup.id} className="h-9 border-border/75 hover:bg-transparent">
              {headerGroup.headers.map((header) => {
                const sorted = header.column.getIsSorted();
                return (
                  <TableHead
                    key={header.id}
                    aria-sort={
                      sorted ? (sorted === "desc" ? "descending" : "ascending") : undefined
                    }
                    className={cn(
                      "h-9 px-3.5 text-xs font-semibold text-foreground/90 bg-card/95",
                      header.column.id === "actions" && PINNED_ACTIONS_CLASS,
                    )}
                  >
                    {header.isPlaceholder ? null : <table.FlexRender header={header} />}
                  </TableHead>
                );
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {rows.length ? (
            rows.map((row) => (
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
  );
}
