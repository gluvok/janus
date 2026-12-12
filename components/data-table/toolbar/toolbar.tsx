"use client";

import type { AppIcon } from "@/lib/icons";
import * as React from "react";
import type { RowData } from "@tanstack/react-table";
import { DataTableSearchInput } from "./search-input";
import { DataTableRefreshButton } from "./refresh-button";
import { DataTableViewOptions } from "./view-options";
import type { FacetedFilterOption } from "./faceted-filter";
import { DataTableFilterRow } from "./filter-row";
import { HeaderSearch } from "@/components/layout/header-search-slot";
import type { UseDataTableReturn } from "@/hooks/data-table/use-data-table";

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
  /** True until the options behind `filterConfigs` first arrive. */
  filtersLoading?: boolean;
}

export function DataTableToolbar<TData extends RowData>({
  instance,
  searchPlaceholder,
  actions,
  filterConfigs = [],
  filtersLoading = false,
}: DataTableToolbarProps<TData>) {
  const { table, search, setSearch, loading, isRefreshing, hasHydrated, refresh } = instance;

  const filtersReady = hasHydrated && !filtersLoading;

  return (
    // A container, so the row lays out by the room the table really has: beside the sidebar a
    // tablet is narrower than its viewport breakpoint suggests.
    <div className="@container flex shrink-0 flex-col">
      {/* One row once there is room: filters on the left, buttons on the right. Narrower, the
      filters drop to a row of their own below the search and buttons. */}
      <div className="flex flex-wrap items-center gap-2">
        <HeaderSearch>
          <div className="order-1 w-full @2xl:w-auto @2xl:max-w-xs @2xl:min-w-56 @2xl:flex-1">
            <DataTableSearchInput
              placeholder={searchPlaceholder}
              value={search}
              onChange={setSearch}
            />
          </div>
        </HeaderSearch>

        <DataTableFilterRow
          instance={instance}
          filterConfigs={filterConfigs}
          filtersReady={filtersReady}
          className="order-3 w-full min-w-0 @2xl:order-2 @2xl:w-auto @2xl:flex-1"
        />

        <div className="order-2 flex w-full items-center gap-2 @2xl:order-3 @2xl:ml-auto @2xl:w-auto">
          {actions && (
            <div className="flex-1 @md:flex-none [&>button]:w-full @md:[&>button]:w-auto">
              {actions}
            </div>
          )}
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <DataTableRefreshButton onClick={refresh} loading={loading || isRefreshing} />
            <DataTableViewOptions table={table} />
          </div>
        </div>
      </div>
    </div>
  );
}
