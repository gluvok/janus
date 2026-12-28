"use client";

import { useEffect } from "react";
import dynamic from "next/dynamic";
import { ErrorBoundary } from "react-error-boundary";
import type { RowData } from "@tanstack/react-table";
import type { UseDataTableReturn } from "@/hooks/data-table/use-data-table";
import { ALL_FILTER, prunedFilterValue } from "@/lib/table/filter-helpers";
import { cn } from "@/lib/utils";
import { DatePickerWithRange } from "../date-range-picker/date-range-picker";
import { DataTableClearButton } from "../clear-button";
import { columnDisplay } from "../features";
import { DataTableFacetedFilter } from "./faceted-filter";
import type { DataTableFilterConfig } from "./toolbar";

// Drag-and-drop sort chips, shown only when two or more sorts are active. The headers sort without
// them, so if they fail to load the page simply goes without.
const DataTableCriteriaBar = dynamic(
  () => import("./criteria-bar").then((m) => m.DataTableCriteriaBar),
  // Without its own loading state, the whole page would show its one while this downloads.
  { loading: () => null },
);

/** Date range, faceted filters, Clear filters and, with several sorts, the sort chips. */
export function DataTableFilterRow<TData extends RowData>({
  instance,
  filterConfigs,
  filtersLoading,
  className,
}: {
  instance: UseDataTableReturn<TData>;
  filterConfigs: DataTableFilterConfig[];
  /** The filters' options haven't arrived yet; until then the row is held back, hidden. */
  filtersLoading: boolean;
  className?: string;
}) {
  const {
    table,
    dateRange,
    setDateRange,
    tableState,
    setFilter,
    hasActiveFilters,
    resetAllFilters,
    hasMultipleSorts,
    sorting,
    setSorting,
  } = instance;
  const filters = tableState.filters;

  // A saved choice can name a user or center that has since been removed. Drop the ids the lists
  // no longer hold, again whenever a re-fetch changes them, so the filter and its rows agree. A
  // removed user or center has no rows, so the page stays where it was.
  const pruneUpdates = filtersLoading
    ? []
    : filterConfigs.flatMap((config) => {
        const saved = filters[config.key];
        const next = saved ? prunedFilterValue(saved, config.options) : null;
        return next !== null ? ([[config.key, next]] as const) : [];
      });
  const pruneKey = pruneUpdates.length > 0 ? JSON.stringify(pruneUpdates) : "";

  useEffect(() => {
    if (!pruneKey) return;
    const updates = JSON.parse(pruneKey) as Array<[string, string]>;
    for (const [key, next] of updates) {
      setFilter(key, next, { keepPage: true });
    }
  }, [pruneKey, setFilter]);

  return (
    <div className={className}>
      {/* Until the filters' options are known, the row keeps its real size but
      stays hidden, so a saved choice never flashes as "All ..." and nothing below shifts.
      The table's own spinner is the only one on screen meanwhile. */}
      <div
        inert={filtersLoading}
        className={cn("flex flex-wrap items-center gap-2", filtersLoading && "invisible")}
      >
        <div className="grid w-full grid-cols-2 gap-2 sm:contents">
          <DatePickerWithRange date={dateRange} onDateChange={setDateRange} />
          {filterConfigs.map((config) => (
            <DataTableFacetedFilter
              key={config.key}
              title={config.title}
              icon={config.categoryIcon}
              options={config.options}
              value={filters[config.key] ?? ALL_FILTER}
              onValueChange={(val: string) => setFilter(config.key, val)}
            />
          ))}
        </div>

        {hasActiveFilters ? (
          <DataTableClearButton label="Clear Filters" onClick={resetAllFilters} />
        ) : null}

        {hasMultipleSorts ? (
          <ErrorBoundary fallback={null}>
            <DataTableCriteriaBar
              sorting={sorting}
              getColumnMeta={(columnId) =>
                columnDisplay(columnId, table.getAllFlatColumnsById()[columnId]?.columnDef.meta)
              }
              onSortingChange={setSorting}
            />
          </ErrorBoundary>
        ) : null}
      </div>
    </div>
  );
}
