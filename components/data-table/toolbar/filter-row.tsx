"use client";

import dynamic from "next/dynamic";
import type { RowData } from "@tanstack/react-table";
import { Spinner } from "@/components/ui/spinner";
import type { UseDataTableReturn } from "@/hooks/data-table/use-data-table";
import { cn } from "@/lib/utils";
import { DatePickerWithRange } from "../date-range-picker/date-range-picker";
import { DataTableClearButton } from "./clear-button";
import { DataTableFacetedFilter } from "./faceted-filter";
import type { DataTableFilterConfig } from "./toolbar";

// Drag-and-drop sort chips, shown only when two or more sorts are active.
const DataTableCriteriaBar = dynamic(() =>
  import("./criteria-bar").then((m) => m.DataTableCriteriaBar),
);

/** Date range, faceted filters, Clear all and, with several sorts, the sort chips. */
export function DataTableFilterRow<TData extends RowData>({
  instance,
  filterConfigs,
  filtersReady,
}: {
  instance: UseDataTableReturn<TData>;
  filterConfigs: DataTableFilterConfig[];
  /** Saved filters and their options are known; until then the row waits under a spinner. */
  filtersReady: boolean;
}) {
  const {
    dateRange,
    setDateRange,
    tableState,
    setFilter,
    hasActiveFilters,
    filtersHidden,
    resetAllFilters,
    hasActiveSorts,
    sorting,
    setSorting,
    removeSort,
    resetSorting,
  } = instance;
  const filters = tableState.filters;

  return (
    <div className="relative mt-2">
      {/* Until saved filters and their options are known, the row keeps its real size but
      stays hidden under a spinner, so a saved choice never flashes as "All ..." and
      nothing below shifts. */}
      <div
        inert={!filtersReady}
        className={cn("flex flex-wrap items-center gap-2", !filtersReady && "invisible")}
      >
        <div
          className={cn(
            "grid w-full grid-cols-2 gap-2 sm:contents",
            filtersHidden && hasActiveSorts && "hidden!",
          )}
        >
          <DatePickerWithRange date={dateRange} onDateChange={setDateRange} />
          {filterConfigs.map((config) => (
            <DataTableFacetedFilter
              key={config.key}
              title={config.title}
              icon={config.categoryIcon}
              options={config.options}
              value={filters[config.key] ?? "all"}
              onValueChange={(val: string) => setFilter(config.key, val)}
            />
          ))}
        </div>

        {hasActiveFilters && !(filtersHidden && hasActiveSorts) && (
          <DataTableClearButton label="Clear all" onClick={resetAllFilters} />
        )}

        {hasActiveSorts && (
          <DataTableCriteriaBar
            sorting={sorting}
            onSortingChange={setSorting}
            onRemoveSort={removeSort}
            onResetSorts={resetSorting}
          />
        )}
      </div>

      {!filtersReady && (
        <div
          role="status"
          aria-label="Loading filters"
          className="absolute inset-0 flex items-center justify-center rounded-md border border-dashed border-border bg-muted/40"
        >
          <Spinner className="size-3.5 text-primary" />
        </div>
      )}
    </div>
  );
}
