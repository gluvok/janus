"use client";

import { useMemo } from "react";
import {
  DataTableContent,
  DataTablePagination,
  DataTableToolbar,
  useDataTable,
  endpointFetcher,
  type FacetedFilterOption,
  type DataTableFilterConfig,
} from "@/components/data-table";
import {
  ArrowDownRight01Icon,
  ArrowUpRight01Icon,
  Building02Icon,
  CircleMinusIcon,
  Edit01Icon,
  Layers01Icon,
  UserEdit01Icon,
} from "@hugeicons/core-free-icons";
import { appIcons } from "@/lib/icons";
import { useFilterOptions } from "@/hooks/use-filter-options";
import { formatCenterOptions, formatUserOptions } from "@/lib/table-filter-helpers";
import type { EntityMode } from "@/stores/use-mode-store";
import { changelogColumns } from "./columns";
import type { Changelog } from "./types";

const ACTION_OPTIONS: FacetedFilterOption[] = [
  { label: "All actions", value: "all", icon: Layers01Icon },
  { label: "Void", value: "void", icon: CircleMinusIcon },
  { label: "Plate correction", value: "plate_correction", icon: Edit01Icon },
];

const ENTRY_TYPE_OPTIONS: FacetedFilterOption[] = [
  { label: "All entry types", value: "all", icon: Layers01Icon },
  { label: "In", value: "in", icon: ArrowDownRight01Icon },
  { label: "Out", value: "out", icon: ArrowUpRight01Icon },
];

export function ChangelogDataTable({ mode }: { mode: EntityMode }) {
  // Changes are made by users in both modes, so the user list is always needed.
  const filterOptions = useFilterOptions({ includeUsers: true });
  const centerOptions = useMemo(
    () => formatCenterOptions(filterOptions.centers, "Centers"),
    [filterOptions.centers],
  );
  const userOptions = useMemo(
    () => formatUserOptions(filterOptions.users, "Users"),
    [filterOptions.users],
  );

  const fetchData = useMemo(() => endpointFetcher<Changelog>(`/api/changelogs/${mode}`), [mode]);

  const dataTable = useDataTable<Changelog>({
    tableId: `${mode}_changelogs`,
    columns: changelogColumns,
    fetchData,
  });

  const filterConfigs: DataTableFilterConfig[] = useMemo(
    () => [
      { key: "action", title: "Action", options: ACTION_OPTIONS, categoryIcon: appIcons.changelog },
      {
        key: "entry_type",
        title: "Entry Type",
        options: ENTRY_TYPE_OPTIONS,
        categoryIcon: Layers01Icon,
      },
      { key: "center_id", title: "Center", options: centerOptions, categoryIcon: Building02Icon },
      { key: "actor_id", title: "User", options: userOptions, categoryIcon: UserEdit01Icon },
    ],
    [centerOptions, userOptions],
  );

  return (
    <div className="flex flex-1 flex-col gap-2 min-w-0 min-h-0 h-full overflow-hidden p-1">
      <DataTableToolbar
        instance={dataTable}
        searchPlaceholder={`Search ${mode} changelog...`}
        filterConfigs={filterConfigs}
        filtersLoading={filterOptions.loading}
      />

      <DataTableContent
        table={dataTable.table}
        loading={dataTable.loading}
        error={dataTable.error}
        onRetry={dataTable.refresh}
      />

      <DataTablePagination table={dataTable.table} loading={dataTable.loading} />
    </div>
  );
}
