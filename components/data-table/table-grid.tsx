"use client";

import { useRef } from "react";
import type { ReactTable, RowData } from "@tanstack/react-table";
import { useIntersectionObserver } from "usehooks-ts";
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
import { ScrollHint } from "./scroll-hint";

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
  const scrollerRef = useRef<HTMLDivElement>(null);
  // The table doesn't know its scroll position. A marker on its right edge does: it is on screen
  // only once the last column is, or when every column fits.
  const { ref: rightEdgeRef, isIntersecting: isScrolledRight } = useIntersectionObserver({
    initialIsIntersecting: true,
  });

  function scrollRight() {
    const scroller = scrollerRef.current;
    scroller?.scrollBy({ left: scroller.clientWidth * 0.6 });
  }

  return (
    <div
      ref={scrollerRef}
      aria-busy={isRefreshing}
      // The primitive’s own scroll box is switched off: with two, neither the header nor the
      // actions column would stay pinned.
      className="@container min-h-0 overflow-auto overscroll-x-contain motion-safe:scroll-smooth *:data-[slot=table-container]:overflow-visible"
    >
      <Table className="min-w-full w-max">
        <TableHeader className="chrome-translucent [--chrome-solid:var(--card)] sticky top-0 z-10 bg-card/95 backdrop-blur-xs shadow-2xs">
          {table.getHeaderGroups().map((headerGroup) => (
            <TableRow key={headerGroup.id} className="h-9 border-border/75 hover:bg-transparent">
              {headerGroup.headers.map((header, index) => {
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
                    {/* Measured from the whole header, the nearest positioned box, not this cell. */}
                    {index === 0 ? (
                      <span
                        ref={rightEdgeRef}
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 right-0 w-1"
                      />
                    ) : null}
                    {header.column.id === "actions" ? (
                      <ScrollHint visible={!isScrolledRight} onScroll={scrollRight} />
                    ) : null}
                  </TableHead>
                );
              })}
            </TableRow>
          ))}
        </TableHeader>
        {/* Rows of the previous page can't be acted on and pulse while the next page loads. */}
        <TableBody className={cn(isRefreshing && "pointer-events-none animate-table-refresh")}>
          {rows.length ? (
            rows.map((row) => (
              <TableRow
                key={row.id}
                data-state={row.getIsSelected() ? "selected" : undefined}
                className={cn(
                  "h-9 border-border/60 transition-colors duration-150 ease-out",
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
                className="h-36 p-0 text-xs text-muted-foreground"
              >
                {/* As wide as the visible part of the table, which can be wider than the screen. */}
                <div className="sticky left-0 flex w-[100cqw] flex-col items-center justify-center gap-2 px-4 py-8 text-center whitespace-normal">
                  <HugeiconsIcon
                    icon={SearchVisualIcon}
                    className="size-5 text-muted-foreground/60"
                    aria-hidden="true"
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
