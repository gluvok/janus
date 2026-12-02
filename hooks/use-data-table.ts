"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { http } from "@/lib/http";
import {
  useTable,
  type ColumnVisibilityState,
  type PaginationState,
  type RowData,
  type RowSelectionState,
  type SortingState,
  type TableMeta,
  type TableOptions,
  type Updater,
} from "@tanstack/react-table";
import type { DateRange } from "react-day-picker";
import { features, type DataTableFeatures } from "@/components/data-table/features";
import { useDebounce } from "@/hooks/use-debounce";
import { getErrorMessage } from "@/lib/utils";
import {
  getDefaultTableState,
  useDataTableStore,
  useTableHydrated,
} from "@/stores/use-data-table-store";

export interface UseDataTableOptions<TData extends RowData> {
  tableId: string;
  columns: TableOptions<DataTableFeatures, TData>["columns"];
  fetchData: (
    params: Record<string, unknown>,
    signal: AbortSignal,
  ) => Promise<{ data: TData[]; totalCount: number }>;
  meta?: TableMeta<DataTableFeatures, TData>;
}

const NO_ROWS: never[] = [];

export function endpointFetcher<TData>(endpoint: string) {
  return async (
    params: Record<string, unknown>,
    signal: AbortSignal,
  ): Promise<{ data: TData[]; totalCount: number }> => {
    const res = await http.get<{ data: TData[]; totalCount: number }>(endpoint, {
      params,
      signal,
    });
    return res.data;
  };
}

export function useDataTable<TData extends RowData>({
  tableId,
  columns,
  fetchData,
  meta,
}: UseDataTableOptions<TData>) {
  const hasHydrated = useTableHydrated();
  const storedTableState = useDataTableStore((s) => s.tables[tableId]);
  const tableState = storedTableState ?? getDefaultTableState(tableId);

  const search = tableState.search;
  const fromIso = tableState.dateRange?.from;
  const toIso = tableState.dateRange?.to;

  const dateRange = useMemo<DateRange | undefined>(() => {
    if (!fromIso) return undefined;
    return {
      from: new Date(fromIso),
      to: toIso ? new Date(toIso) : undefined,
    };
  }, [fromIso, toIso]);

  const sorting = tableState.sorting;
  const pagination = tableState.pagination;
  const columnVisibility = tableState.columnVisibility;

  // Serialized so the selection reset below depends on the filters' values, not the object's
  // identity.
  const filtersKey = useMemo(() => JSON.stringify(tableState.filters), [tableState.filters]);

  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const selectionResetKey = `${pagination.pageIndex}\0${search}\0${filtersKey}\0${fromIso ?? ""}\0${toIso ?? ""}`;
  const [prevSelectionResetKey, setPrevSelectionResetKey] = useState(selectionResetKey);
  if (selectionResetKey !== prevSelectionResetKey) {
    setPrevSelectionResetKey(selectionResetKey);
    if (Object.keys(rowSelection).length > 0) {
      setRowSelection({});
    }
  }

  const debouncedSearch = useDebounce(search, 300);

  const setSearch = useCallback(
    (val: string) => useDataTableStore.getState().setTableSearch(tableId, val),
    [tableId],
  );
  const setFilter = useCallback(
    (key: string, val: string) => useDataTableStore.getState().setTableFilter(tableId, key, val),
    [tableId],
  );
  const setDateRange = useCallback(
    (range: DateRange | undefined) =>
      useDataTableStore
        .getState()
        .setTableDateRange(
          tableId,
          range ? { from: range.from?.toISOString(), to: range.to?.toISOString() } : undefined,
        ),
    [tableId],
  );
  const setSorting = useCallback(
    (updater: Updater<SortingState>) =>
      useDataTableStore.getState().setTableSorting(tableId, updater),
    [tableId],
  );
  const removeSort = useCallback(
    (columnId: string) => useDataTableStore.getState().removeTableSort(tableId, columnId),
    [tableId],
  );
  const resetSorting = useCallback(
    () => useDataTableStore.getState().resetTableSorting(tableId),
    [tableId],
  );
  const setPagination = useCallback(
    (updater: Updater<PaginationState>) =>
      useDataTableStore.getState().setTablePagination(tableId, updater),
    [tableId],
  );
  const setColumnVisibility = useCallback(
    (updater: Updater<ColumnVisibilityState>) =>
      useDataTableStore.getState().setTableColumnVisibility(tableId, updater),
    [tableId],
  );
  const setFiltersHidden = useCallback(
    (hidden: boolean) => useDataTableStore.getState().setTableFiltersHidden(tableId, hidden),
    [tableId],
  );
  const resetAllFilters = useCallback(() => {
    useDataTableStore.getState().resetTableFilters(tableId);
  }, [tableId]);

  // Typing resets the page at once but the search itself is debounced: wait for it, or a page
  // past the first would fetch twice (old search, then new).
  const isSearchSettled = search === debouncedSearch;

  const queryParams: Record<string, unknown> = {
    page: pagination.pageIndex + 1,
    pageSize: pagination.pageSize,
    sort:
      sorting.length > 0
        ? sorting.map((s) => `${s.id}.${s.desc ? "desc" : "asc"}`).join(",")
        : "none",
    ...(debouncedSearch && { search: debouncedSearch }),
    ...(fromIso && { from: fromIso }),
    ...(toIso && { to: toIso }),
    ...tableState.filters,
  };

  // The key carries every parameter, so a response is only ever shown for the state that asked
  // for it, and a request nobody is waiting for any more is aborted.
  const query = useQuery({
    queryKey: ["data-table", tableId, queryParams],
    queryFn: ({ signal }) => fetchData(queryParams, signal),
    enabled: hasHydrated && isSearchSettled,
    // The last page's rows and count stay in place until the next page arrives.
    placeholderData: keepPreviousData,
  });

  const data = query.data?.data ?? NO_ROWS;
  const totalCount = query.data?.totalCount ?? 0;
  const loading = query.isPending || query.isFetching;
  const error =
    query.error && !query.isFetching
      ? getErrorMessage(query.error, "An unexpected error occurred.")
      : null;

  const { refetch } = query;
  const refresh = useCallback(() => {
    void refetch();
  }, [refetch]);

  // Rows were removed since this page was chosen: step back to the last page. Only a count
  // that was just fetched for this page says so; one cached from an earlier visit may be old.
  const isCountFresh = query.isSuccess && !query.isFetching && !query.isPlaceholderData;
  const loadedCount = isCountFresh ? query.data.totalCount : undefined;
  useEffect(() => {
    if (loadedCount === undefined) return;
    const lastPageIndex = Math.max(0, Math.ceil(loadedCount / pagination.pageSize) - 1);
    if (pagination.pageIndex > lastPageIndex) {
      useDataTableStore
        .getState()
        .setTablePagination(tableId, (prev) => ({ ...prev, pageIndex: lastPageIndex }));
    }
  }, [loadedCount, pagination.pageIndex, pagination.pageSize, tableId]);

  const table = useTable({
    features,
    data,
    columns,
    getRowId: (row, index) => {
      if ("id" in row) {
        const id = (row as { id?: unknown }).id;
        if (typeof id === "string" || typeof id === "number") {
          return String(id);
        }
      }
      return String(index);
    },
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

  const selectedRows = useMemo(() => {
    return table.getSelectedRowModel().rows.map((r) => r.original);
  }, [table, rowSelection]);
  const selectedCount = selectedRows.length;

  return {
    table,
    data,
    loading,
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
