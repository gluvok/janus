"use client";

import type { AppIcon } from "@/lib/icons";
import * as React from "react";
import type { RowData } from "@tanstack/react-table";
import { DataTableSearchInput } from "./search-input";
import { DataTableRefreshButton } from "./refresh-button";
import { DataTableViewOptions } from "./view-options";
import type { FacetedFilterOption } from "./faceted-filter";
import { DataTableFilterRow } from "./filter-row";
import { FiltersToggleButton } from "./filters-toggle-button";
import type { UseDataTableReturn } from "@/hooks/data-table/use-data-table";
import { cn } from "@/lib/utils";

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
    loading,
    isRefreshing,
    hasHydrated,
    refresh,
    hasActiveFilters,
    filtersHidden,
    setFiltersHidden,
    hasActiveSorts,
  } = instance;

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
            <FiltersToggleButton
              filtersHidden={filtersHidden}
              hasActiveFilters={hasActiveFilters}
              controlsId={filtersId}
              onToggle={() => setFiltersHidden(!filtersHidden)}
            />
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
          <DataTableFilterRow
            instance={instance}
            filterConfigs={filterConfigs}
            filtersReady={filtersReady}
          />
        </div>
      </div>
    </div>
  );
}
