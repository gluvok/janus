"use client";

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
import { DataTableCriteriaBar } from "./criteria-bar";
import { DatePickerWithRange } from "./date-range-picker";
import type { UseDataTableReturn } from "@/hooks/use-data-table";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export interface DataTableFilterConfig {
  key: string;
  title: string;
  options: FacetedFilterOption[];
  categoryIcon: React.ComponentProps<typeof HugeiconsIcon>["icon"];
}

export interface DataTableToolbarProps<TData extends RowData> {
  instance: UseDataTableReturn<TData>;
  searchPlaceholder: string;
  actions?: React.ReactNode;
  loading?: boolean;
  filterConfigs?: DataTableFilterConfig[];
  /** Set while the options behind `filterConfigs` are still being fetched. */
  filtersPending?: Promise<void> | null;
}

export function DataTableToolbar<TData extends RowData>({
  instance,
  searchPlaceholder,
  actions,
  loading: customLoading,
  filterConfigs = [],
  filtersPending = null,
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
    filtersHidden,
    setFiltersHidden,
    resetAllFilters,
    hasActiveSorts,
    sorting,
    setSorting,
    removeSort,
    resetSorting,
  } = instance;

  const loading = customLoading ?? instanceLoading;
  const filters = tableState.filters;

  const filtersId = React.useId();

  return (
    <div className="flex shrink-0 flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-full sm:w-auto sm:max-w-md sm:min-w-56 sm:flex-1">
          <DataTableSearchInput
            placeholder={searchPlaceholder}
            value={search}
            onChange={setSearch}
          />
        </div>

        <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
          {actions && (
            <div className="flex-1 sm:flex-none [&>button]:w-full sm:[&>button]:w-auto">
              {actions}
            </div>
          )}
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setFiltersHidden(!filtersHidden)}
              aria-expanded={!filtersHidden}
              aria-controls={filtersId}
              className="relative h-7 shrink-0 gap-1 px-2 text-2xs text-muted-foreground hover:text-foreground"
            >
              <HugeiconsIcon icon={FilterHorizontalIcon} className="size-3.5 shrink-0" />
              <span className="max-sm:sr-only">
                {filtersHidden ? "Show filters" : "Hide filters"}
              </span>
              {filtersHidden && hasActiveFilters && (
                <span
                  aria-label="Filters are applied"
                  className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-primary"
                />
              )}
            </Button>
            <DataTableRefreshButton onClick={refresh} loading={loading} />
            <DataTableViewOptions table={table} />
          </div>
        </div>
      </div>

      <div id={filtersId} hidden={filtersHidden && !hasActiveSorts}>
        <div className="flex flex-wrap items-center gap-2">
          <div
            className={cn("grid w-full grid-cols-2 gap-2 sm:contents", filtersHidden && "hidden!")}
          >
            <div className="col-span-2 sm:col-auto">
              <DatePickerWithRange date={dateRange} onDateChange={setDateRange} />
            </div>
            {/* Until their options are known the filters wait as same-height placeholders, so a
                saved choice never flashes as "All ..." and nothing below shifts. */}
            <React.Suspense
              fallback={filterConfigs.map((config) => (
                <Skeleton key={config.key} className="h-8 sm:w-36" />
              ))}
            >
              <ToolbarFilters
                pending={filtersPending}
                configs={filterConfigs}
                values={filters}
                onChange={setFilter}
              />
            </React.Suspense>
          </div>

          {hasActiveFilters && !filtersHidden && (
            <DataTableClearButton label="Clear all" onClick={resetAllFilters} />
          )}

          <DataTableCriteriaBar
            hasActiveSorts={hasActiveSorts}
            sorting={sorting}
            onSortingChange={setSorting}
            onRemoveSort={removeSort}
            onResetSorts={resetSorting}
          />
        </div>
      </div>
    </div>
  );
}

function ToolbarFilters({
  pending,
  configs,
  values,
  onChange,
}: {
  pending: Promise<void> | null;
  configs: DataTableFilterConfig[];
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
}) {
  if (pending) React.use(pending);

  return configs.map((config) => (
    <DataTableFacetedFilter
      key={config.key}
      title={config.title}
      icon={config.categoryIcon}
      options={config.options}
      value={values[config.key] ?? "all"}
      onValueChange={(value: string) => onChange(config.key, value)}
    />
  ));
}
