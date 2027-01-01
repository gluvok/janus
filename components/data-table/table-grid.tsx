"use client";

import { useRef, type FocusEvent } from "react";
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

/**
 * The browser scrolls a focused control just inside the scroller's edge, which is under the pinned
 * actions column or header. scroll-padding can't fix it: it also scrolls for the pinned controls.
 */
function uncoverFocused({ currentTarget: scroller, target }: FocusEvent<HTMLDivElement>) {
  const cell = target.closest("td, th");
  const actionsCell = cell?.parentElement?.querySelector("[data-pinned]");
  // Only for the keyboard: scrolling under a mouse press would move the control from the pointer.
  if (!cell || !target.matches(":focus-visible")) return;

  const { right, top } = target.getBoundingClientRect();
  const headerBottom = scroller.querySelector("thead")?.getBoundingClientRect().bottom ?? top;
  // The actions column is pinned sideways only: its own buttons can still be under the header.
  const behindActions =
    actionsCell && cell !== actionsCell ? right - actionsCell.getBoundingClientRect().left : 0;
  const left = Math.max(0, behindActions);
  const up = cell.tagName === "TH" ? 0 : Math.min(0, top - headerBottom);
  if (left || up) scroller.scrollBy({ left, top: up });
}

/** The table's sticky header and its rows, or the empty message when there are none. */
export function DataTableGrid<TData extends RowData>({
  table,
  label,
  isRefreshing,
  emptyMessage,
  getRowClassName,
}: {
  table: ReactTable<DataTableFeatures, TData>;
  label: string;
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
    onChange: (isIntersecting) => {
      const scroller = scrollerRef.current;
      // The hint is about to turn inert, which would drop the focus it has if it was just pressed.
      if (isIntersecting && scroller?.querySelector("[data-scroll-hint]:focus")) {
        scroller.focus({ preventScroll: true });
      }
    },
  });

  function scrollRight() {
    const scroller = scrollerRef.current;
    scroller?.scrollBy({ left: scroller.clientWidth * 0.6 });
  }

  return (
    <div
      ref={scrollerRef}
      data-table-rows=""
      role="group"
      aria-label={label}
      // Takes the focus from controls that go away when used, e.g. the bulk actions bar.
      tabIndex={-1}
      onFocus={uncoverFocused}
      aria-busy={isRefreshing}
      // The primitive’s own scroll box is switched off: with two, neither the header nor the
      // actions column would stay pinned.
      className="@container min-h-0 overflow-auto -outline-offset-2 outline-ring/50 focus-visible:outline-2 overscroll-x-contain motion-safe:scroll-smooth *:data-[slot=table-container]:overflow-visible"
    >
      <Table aria-label={label} className="min-w-full w-max">
        <TableHeader className="chrome-translucent [--chrome-solid:var(--card)] sticky top-0 z-10 bg-card/95 backdrop-blur-xs shadow-2xs">
          {table.getHeaderGroups().map((headerGroup) => (
            <TableRow key={headerGroup.id} className="h-9 border-border/75 hover:bg-transparent">
              {headerGroup.headers.map((header, index) => {
                const sorted = header.column.getIsSorted();
                return (
                  <TableHead
                    key={header.id}
                    data-pinned={header.column.id === "actions" || undefined}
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
                    data-pinned={cell.column.id === "actions" || undefined}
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
