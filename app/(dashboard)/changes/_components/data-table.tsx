"use client";

import {
  DataTableLayout,
  useDataTable,
  endpointFetcher,
  VOID_ROW_CLASS,
} from "@/components/data-table";
import { useFilterOptions } from "@/hooks/use-filter-options";
import type { OperationalMode } from "@/lib/rbac";
import type { Changes } from "@/lib/schemas/changes";
import { changesColumns } from "./columns";
import { changeFilterConfigs } from "./filter-configs";

export function ChangesDataTable({ mode }: { mode: OperationalMode }) {
  // Changes are made by users in both modes, so the user list is always needed.
  const filterOptions = useFilterOptions({ includeUsers: true });

  const dataTable = useDataTable<Changes>({
    tableId: `${mode}_changes`,
    columns: changesColumns,
    fetchData: endpointFetcher(`/api/changes/${mode}`),
  });

  return (
    <DataTableLayout
      instance={dataTable}
      searchPlaceholder={`Search ${mode} changes...`}
      filterConfigs={changeFilterConfigs(mode, filterOptions.centers, filterOptions.users)}
      filtersLoading={filterOptions.loading}
      getRowClassName={(log) => (log.action === "plate_correction" ? undefined : VOID_ROW_CLASS)}
    />
  );
}
