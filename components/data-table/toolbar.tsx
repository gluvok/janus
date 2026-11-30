"use client";

import * as React from "react";
import type { RowData } from "@tanstack/react-table";
import { HugeiconsIcon } from "@hugeicons/react";
import { DataTableSearchInput } from "./search-input";
import { DataTableRefreshButton } from "./refresh-button";
import { DataTableViewOptions } from "./view-options";
import { DataTableFacetedFilter, type FacetedFilterOption } from "./faceted-filter";
import { DataTableClearButton } from "./clear-button";
import { DataTableCriteriaBar } from "./criteria-bar";
import { DatePickerWithRange } from "./date-range-picker";
import type { UseDataTableReturn } from "@/hooks/use-data-table";
import { cn } from "@/lib/utils";

export interface DataTableFilterConfig {
  key: string;
  title: string;
  options: FacetedFilterOption[];
  /** @deprecated Unused; retained temporarily as optional until callers remove it. */
  variant?: "stone" | "emerald" | "orange" | "primary";
  categoryIcon: React.ComponentProps<typeof HugeiconsIcon>["icon"];
}

export interface DataTableToolbarProps<TData extends RowData> {
  instance: UseDataTableReturn<TData>;
  searchPlaceholder: string;
  actions?: React.ReactNode;
  loading?: boolean;
  filterConfigs?: DataTableFilterConfig[];
}

export function DataTableToolbar<TData extends RowData>({
  instance,
  searchPlaceholder,
  actions,
  loading: customLoading,
  filterConfigs = [],
}: DataTableToolbarProps<TData>) {
  const {
    table,
    search,
    setSearch,
    dateRange,
    setDateRange,
    loading: instanceLoading,
    refresh,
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

  const loading = customLoading ?? instanceLoading;
  const filters = tableState.filters;

  return (
    <div className="flex flex-col gap-2.5 shrink-0">
      {/* Controls Container: Mobile Multi-Row / Desktop Split Row */}
      {/* Phones: search / date + refresh + columns / full-width action.
          Tablets: search + action / date + refresh + columns.
          Desktop (lg): everything on one line. */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-full sm:order-1 sm:w-auto sm:min-w-48 sm:flex-1 lg:order-0 lg:flex-none">
          <DataTableSearchInput
            placeholder={searchPlaceholder}
            value={search}
            onChange={setSearch}
          />
        </div>

        <div className="min-w-0 flex-1 sm:order-4 sm:flex-initial lg:order-0">
          <DatePickerWithRange date={dateRange} onDateChange={setDateRange} />
        </div>

        <div
          className={cn(
            "flex shrink-0 items-center gap-2 sm:order-5 sm:ml-auto lg:order-last",
            actions && "lg:ml-0",
          )}
        >
          <DataTableRefreshButton onClick={refresh} loading={loading} />
          <DataTableViewOptions table={table} />
        </div>

        {actions && (
          <>
            <div className="w-full sm:order-2 sm:w-auto lg:order-0 lg:ml-auto [&>button]:w-full sm:[&>button]:w-auto">
              {actions}
            </div>
            <div aria-hidden="true" className="hidden h-0 basis-full sm:order-3 sm:max-lg:block" />
          </>
        )}
      </div>

      {/* Row 2: Entity Facets + Unified Clear All + Multi-Sort Priority Chips */}
      {(filterConfigs.length > 0 || hasActiveFilters || hasActiveSorts) && (
        <div className="flex flex-wrap items-center gap-2">
          {filterConfigs.length > 0 && (
            <div className="grid w-full grid-cols-2 gap-2 sm:contents">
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
          )}

          {hasActiveFilters && <DataTableClearButton label="Clear all" onClick={resetAllFilters} />}

          <DataTableCriteriaBar
            hasActiveSorts={hasActiveSorts}
            sorting={sorting}
            onSortingChange={setSorting}
            onRemoveSort={removeSort}
            onResetSorts={resetSorting}
          />
        </div>
      )}
    </div>
  );
}
