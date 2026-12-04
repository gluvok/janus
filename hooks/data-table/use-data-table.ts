import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useTable, type RowData, type TableMeta, type TableOptions } from "@tanstack/react-table";
import type { DateRange } from "react-day-picker";
import { features, type DataTableFeatures } from "@/components/data-table/features";
import { queryKeys } from "@/lib/query-keys";
import { getDefaultTableState } from "@/lib/table/strategy";
import { readTableQueryState, toTableApiParams } from "@/lib/table/url-state";
import { useDataTableStore, useTableHydrated } from "@/stores/data-table";
import { tableActions } from "./table-actions";
import { getRowId } from "./get-row-id";
import { useClampPage } from "./use-clamp-page";
import { useSelectionReset } from "./use-selection-reset";
import { useTableFetchState } from "./use-table-fetch-state";

interface UseDataTableOptions<TData extends RowData> {
  tableId: string;
  columns: TableOptions<DataTableFeatures, TData>["columns"];
  fetchData: (
    params: Record<string, unknown>,
    signal: AbortSignal,
  ) => Promise<{ data: TData[]; totalCount: number }>;
  meta?: TableMeta<DataTableFeatures, TData>;
}

const NO_ROWS: never[] = [];

export function useDataTable<TData extends RowData>({
  tableId,
  columns,
  fetchData,
  meta,
}: UseDataTableOptions<TData>) {
  const hasHydrated = useTableHydrated();
  const defaults = getDefaultTableState(tableId);
  // The query is the URL's; column visibility and the filters toggle are this browser's.
  const queryState = readTableQueryState(useSearchParams(), tableId);
  const viewPrefs = useDataTableStore((s) => s.tables[tableId]);
  const tableState = {
    ...queryState,
    columnVisibility: viewPrefs?.columnVisibility ?? defaults.columnVisibility,
    filtersHidden: viewPrefs?.filtersHidden ?? defaults.filtersHidden,
  };

  const fromIso = tableState.dateRange?.from;
  const toIso = tableState.dateRange?.to;

  const dateRange: DateRange | undefined = fromIso
    ? { from: new Date(fromIso), to: toIso ? new Date(toIso) : undefined }
    : undefined;

  const sorting = tableState.sorting;
  const pagination = tableState.pagination;
  const columnVisibility = tableState.columnVisibility;

  // The filters are serialized, so the selection resets when their values change, not their
  // object's identity.
  const [rowSelection, setRowSelection] = useSelectionReset(
    `${pagination.pageIndex}\0${queryState.search}\0${JSON.stringify(tableState.filters)}\0${fromIso ?? ""}\0${toIso ?? ""}`,
  );

  const {
    setSearch: writeSearch,
    setFilter,
    setDateRange,
    setSorting,
    removeSort,
    resetSorting,
    setPagination,
    setColumnVisibility,
    setFiltersHidden,
    resetAllFilters: resetQuery,
  } = tableActions(tableId);

  // The search box shows what's typed at once; the URL (and so the query) gets it once typing
  // pauses, so each keystroke doesn't fetch. Clearing applies at once.
  const [search, setSearchInput] = useState(queryState.search);
  const searchTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(searchTimer.current), []);
  const setSearch = (value: string) => {
    setSearchInput(value);
    clearTimeout(searchTimer.current);
    if (!value) writeSearch("");
    else searchTimer.current = setTimeout(() => writeSearch(value), 300);
  };
  // The URL's search changed without typing (a nav link, back/forward): show it in the box.
  const [shownUrlSearch, setShownUrlSearch] = useState(queryState.search);
  if (queryState.search !== shownUrlSearch) {
    setShownUrlSearch(queryState.search);
    setSearchInput(queryState.search);
  }
  const resetAllFilters = () => {
    clearTimeout(searchTimer.current);
    setSearchInput("");
    resetQuery();
  };

  const queryParams = toTableApiParams(queryState);

  // The key carries every parameter, so a response is only ever shown for the state that asked
  // for it, and a request nobody is waiting for any more is aborted.
  const query = useQuery({
    queryKey: [...queryKeys.dataTable(tableId), queryParams],
    queryFn: ({ signal }) => fetchData(queryParams, signal),
    enabled: hasHydrated,
    // The last page's rows and count stay in place until the next page arrives.
    placeholderData: keepPreviousData,
    // Rows the server just read for this page load (TablePrefetch tags them) aren't asked for
    // again on mount. Anything this browser fetched itself is stale at once, as before: a cached
    // page count may be out of date.
    staleTime: (query) => (query.state.data && "prefetched" in query.state.data ? 10_000 : 0),
  });

  const data = query.data?.data ?? NO_ROWS;
  const totalCount = query.data?.totalCount ?? 0;
  const { loading, isRefreshing, error, refresh } = useTableFetchState(
    query,
    JSON.stringify(queryParams),
  );

  // Only a count that was just fetched for this page says rows were removed; one cached from an
  // earlier visit may be old.
  const isCountFresh = query.isSuccess && !query.isFetching && !query.isPlaceholderData;
  useClampPage(tableId, pagination, isCountFresh ? query.data.totalCount : undefined);

  const table = useTable({
    features,
    data,
    columns,
    getRowId,
    manualPagination: true,
    rowCount: totalCount,
    manualSorting: true,
    enableMultiSort: true,
    onPaginationChange: setPagination,
    onSortingChange: setSorting,
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: setRowSelection,
    meta,
    state: {
      pagination,
      sorting,
      columnVisibility,
      rowSelection,
    },
  });

  // On one sort or zero sort, never show sort chips (header arrow handles single sort)
  const hasActiveSorts = sorting.length > 1;
  const hasActiveFilters = Boolean(
    dateRange?.from || Object.values(tableState.filters).some((v) => v !== "all" && v !== ""),
  );

  const selectedRows = table.getSelectedRowModel().rows.map((r) => r.original);
  const selectedCount = selectedRows.length;

  return {
    table,
    data,
    loading,
    isRefreshing,
    error,
    hasHydrated,
    search,
    setSearch,
    dateRange,
    setDateRange,
    sorting,
    setSorting,
    removeSort,
    resetSorting,
    setRowSelection,
    selectedRows,
    selectedCount,
    hasActiveSorts,
    hasActiveFilters,
    resetAllFilters,
    setFilter,
    filtersHidden: tableState.filtersHidden,
    setFiltersHidden,
    refresh,
    tableState,
  };
}

export type UseDataTableReturn<TData extends RowData> = ReturnType<typeof useDataTable<TData>>;
