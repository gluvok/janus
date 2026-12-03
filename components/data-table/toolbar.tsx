"use client";

import type { AppIcon } from "@/lib/icons";
import dynamic from "next/dynamic";
import * as React from "react";
import type { RowData } from "@tanstack/react-table";
import { HugeiconsIcon } from "@hugeicons/react";
import { FilterHorizontalIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { DataTableSearchInput } from "./search-input";
import { DataTableRefreshButton } from "./refresh-button";
import { DataTableViewOptions } from "./view-options";
import { DataTableFacetedFilter, type FacetedFilterOption } from "./faceted-filter";
import { DataTableClearButton } from "./clear-button";
import { DatePickerWithRange } from "./date-range-picker/date-range-picker";
import type { UseDataTableReturn } from "@/hooks/data-table/use-data-table";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

// Drag-and-drop sort chips, shown only when two or more sorts are active.
const DataTableCriteriaBar = dynamic(() =>
  import("./criteria-bar").then((m) => m.DataTableCriteriaBar),
);

export interface DataTableFilterConfig {
  key: string;
  title: string;
  options: FacetedFilterOption[];
  categoryIcon: AppIcon;
}

interface DataTableToolbarProps<TData extends RowData> {
  instance: UseDataTableReturn<TData>;
  searchPlaceholder: string;
  actions?: React.ReactNode;
  filterConfigs?: DataTableFilterConfig[];
  /** True while the options behind `filterConfigs` are still being fetched. */
  filtersLoading?: boolean;
}

export function DataTableToolbar<TData extends RowData>({
  instance,
  searchPlaceholder,
  actions,
  filterConfigs = [],
  filtersLoading = false,
}: DataTableToolbarProps<TData>) {
  const {
    table,
    search,
    setSearch,
    dateRange,
    setDateRange,
    loading,
    isRefreshing,
    hasHydrated,
    refresh,
    tableState,
    setFilter,
    hasActiveFilters,
    filtersHidden,
    setFiltersHidden,
    resetAllFilters,
    hasActiveSorts,
    sorting,
    setSorting,
    removeSort,
    resetSorting,
  } = instance;

  const filters = tableState.filters;

  const filtersReady = hasHydrated && !filtersLoading;
  const filtersId = React.useId();
  // Sort chips share the row, so it stays open while there are any.
  const filtersCollapsed = filtersHidden && !hasActiveSorts;

  return (
    // A container, so the first row lays out by the room the table really has: beside the
    // sidebar a tablet is narrower than its viewport breakpoint suggests.
    <div className="@container flex shrink-0 flex-col">
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-full @2xl:w-auto @2xl:max-w-xs @2xl:min-w-56 @2xl:flex-1">
          <DataTableSearchInput
            placeholder={searchPlaceholder}
            value={search}
            onChange={setSearch}
          />
        </div>

        <div className="flex w-full items-center gap-2 @2xl:ml-auto @2xl:w-auto">
          {actions && (
            <div className="flex-1 @md:flex-none [&>button]:w-full @md:[&>button]:w-auto">
              {actions}
            </div>
          )}
          <div className="ml-auto flex shrink-0 items-center gap-2">
            {/* The label never changes, so toggling moves nothing beside it. */}
            <Button
              variant="outline"
              size="sm"
              onClick={() => setFiltersHidden(!filtersHidden)}
              aria-pressed={!filtersHidden}
              aria-controls={filtersId}
              title={filtersHidden ? "Show filters" : "Hide filters"}
              className={cn(
                "relative h-7 shrink-0 gap-1 px-2 text-2xs text-muted-foreground hover:text-foreground",
                !filtersHidden && "bg-accent text-foreground",
              )}
            >
              <HugeiconsIcon icon={FilterHorizontalIcon} className="size-3.5 shrink-0" />
              <span>Filters</span>
              {filtersHidden && hasActiveFilters && (
                <span
                  aria-label="Filters are applied"
                  className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-primary"
                />
              )}
            </Button>
            <DataTableRefreshButton onClick={refresh} loading={loading || isRefreshing} />
            <DataTableViewOptions table={table} />
          </div>
        </div>
      </div>

      {/* Collapses by animating its row height, so the table slides instead of jumping. */}
      <div
        id={filtersId}
        inert={filtersCollapsed}
        className={cn(
          "grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none",
          filtersCollapsed ? "grid-rows-[0fr]" : "grid-rows-[1fr]",
        )}
      >
        {/* The padding, cancelled by the margin, keeps focus rings from being clipped. */}
        <div className="-m-0.5 min-h-0 overflow-hidden p-0.5">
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
        </div>
      </div>
    </div>
  );
}
