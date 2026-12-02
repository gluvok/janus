"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { getDefaultTableState, useDataTableStore } from "@/stores/use-data-table-store";

export interface DataTableSkeletonProps {
  tableId: string;
  /** How many filters the table shows beside the date picker. */
  filters?: number;
}

/**
 * Stand-in for a table page while its first rows load. It mirrors the real layout (toolbar,
 * filter row, rows at the table's row height, pagination) so nothing moves when they arrive.
 */
export function DataTableSkeleton({ tableId, filters = 0 }: DataTableSkeletonProps) {
  const saved = useDataTableStore((s) => s.tables[tableId]) ?? getDefaultTableState(tableId);

  return (
    <div
      role="status"
      aria-label="Loading table"
      className="flex flex-1 flex-col gap-2 min-w-0 min-h-0 h-full overflow-hidden p-1"
    >
      <div className="flex shrink-0 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Skeleton className="h-8 w-full sm:w-auto sm:max-w-md sm:min-w-56 sm:flex-1" />
          <div className="flex w-full items-center justify-end gap-2 sm:ml-auto sm:w-auto">
            <Skeleton className="h-7 w-9 sm:w-24" />
            <Skeleton className="h-7 w-20" />
            <Skeleton className="h-7 w-22" />
          </div>
        </div>
        {!saved.filtersHidden && (
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            <Skeleton className="col-span-2 h-8 sm:w-28" />
            {Array.from({ length: filters }, (_, index) => (
              <Skeleton key={index} className="h-8 sm:w-36" />
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-1 min-h-0 flex-col justify-start">
        <div className="flex h-fit max-h-full w-full flex-col overflow-hidden rounded-lg border border-border/75 bg-card shadow-2xs">
          <div className="h-9 shrink-0 border-b border-border/75" />
          {Array.from({ length: saved.pagination.pageSize }, (_, index) => (
            <div
              key={index}
              className="flex h-9 shrink-0 items-center border-b border-border/60 px-3.5 last:border-b-0"
            >
              <Skeleton className="h-3 w-full" />
            </div>
          ))}
        </div>
      </div>

      <div className="flex shrink-0 flex-col items-center justify-between gap-2.5 px-0.5 py-2 sm:px-2.5 lg:flex-row lg:gap-3">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-7 w-full lg:w-96" />
      </div>
    </div>
  );
}
