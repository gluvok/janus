import { lazy, Suspense, useEffect } from "react";
import type { RowData } from "@tanstack/react-table";
import type { UseDataTableReturn } from "@/hooks/data-table/use-data-table";
import { prunedFilterValue } from "@/lib/table/filter-helpers";
import { cn } from "cn";
import { DatePickerWithRange } from "../date-range-picker/date-range-picker";
import { DataTableClearButton } from "./clear-button";
import { DataTableFacetedFilter } from "./faceted-filter";
import type { DataTableFilterConfig } from "./toolbar";

// Drag-and-drop sort chips, shown only when two or more sorts are active.
const DataTableCriteriaBar = lazy(() =>
  import("./criteria-bar").then((m) => ({ default: m.DataTableCriteriaBar })),
);

/** Date range, faceted filters, Clear filters and, with several sorts, the sort chips. */
export function DataTableFilterRow<TData extends RowData>({
  instance,
  filterConfigs,
  filtersReady,
  className,
}: {
  instance: UseDataTableReturn<TData>;
  filterConfigs: DataTableFilterConfig[];
  /** Saved filters and their options are known; until then the row is held back, hidden. */
  filtersReady: boolean;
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
    hasActiveSorts,
    sorting,
    setSorting,
    removeSort,
    resetSorting,
  } = instance;
  const filters = tableState.filters;

  // A saved choice can name a user or center that has since been removed. Drop the ids that the
  // lists no longer hold, again whenever a re-fetch changes them, so the filter and its rows agree. A removed user or center
  // has no rows, so the page stays where it was.
  useEffect(() => {
    if (!filtersReady) return;
    for (const config of filterConfigs) {
      const saved = filters[config.key];
      const next = saved ? prunedFilterValue(saved, config.options) : null;
      if (next !== null) setFilter(config.key, next, { keepPage: true });
    }
  }, [filtersReady, filterConfigs, filters, setFilter]);

  return (
    <div className={className}>
      {/* Until saved filters and their options are known, the row keeps its real size but
      stays hidden, so a saved choice never flashes as "All ..." and nothing below shifts.
      The table's own spinner is the only one on screen meanwhile. */}
      <div
        inert={!filtersReady}
        className={cn("flex flex-wrap items-center gap-2", !filtersReady && "invisible")}
      >
        <div className="grid w-full grid-cols-2 gap-2 sm:contents">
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

        {hasActiveFilters && (
          <DataTableClearButton label="Clear filters" onClick={resetAllFilters} />
        )}

        {hasActiveSorts && (
          <Suspense fallback={null}>
            <DataTableCriteriaBar
              sorting={sorting}
              getColumnMeta={(columnId) => {
                const meta = table.getAllFlatColumnsById()[columnId]?.columnDef.meta;
                return { title: meta?.title ?? columnId.replace(/_/g, " "), icon: meta?.icon };
              }}
              onSortingChange={setSorting}
              onRemoveSort={removeSort}
              onResetSorts={resetSorting}
            />
          </Suspense>
        )}
      </div>
    </div>
  );
}
