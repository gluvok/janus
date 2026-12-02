"use client";

import { use, useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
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
import { isTableRequestStale, readTableRequest, type TableResult } from "@/lib/table-request";
import {
  getDefaultTableState,
  useDataTableStore,
  useTableHydrated,
} from "@/stores/use-data-table-store";

export interface UseDataTableOptions<TData extends RowData> {
  tableId: string;
  columns: TableOptions<DataTableFeatures, TData>["columns"];
  fetchData: (params: Record<string, unknown>) => Promise<{ data: TData[]; totalCount: number }>;
  extraParams?: Record<string, unknown>;
  meta?: TableMeta<DataTableFeatures, TData>;
}

const NO_ROWS: TableResult<never> = { data: [], totalCount: 0, error: null };

export function endpointFetcher<TData>(endpoint: string) {
  return async (
    params: Record<string, unknown>,
  ): Promise<{ data: TData[]; totalCount: number }> => {
    const res = await http.get<{ data: TData[]; totalCount: number }>(endpoint, { params });
    return res.data;
  };
}

/**
 * Table state plus its rows. The rows are read with `use`, so the calling component
 * suspends until the first page arrives: render it inside a `<Suspense>` boundary (see
 * `DataTableSkeleton`). Later changes keep the current rows on screen and set `loading`.
 */
export function useDataTable<TData extends RowData>({
  tableId,
  columns,
  fetchData,
  extraParams,
  meta,
}: UseDataTableOptions<TData>) {
  const hasHydrated = useTableHydrated();
  const storedTableState = useDataTableStore((s) => s.tables[tableId]);
  const tableState = storedTableState ?? getDefaultTableState(tableId);
  const [reloadKey, setReloadKey] = useState(0);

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

  // Serialized extraParams and filters string for dependency stability
  const extraParamsKey = useMemo(() => JSON.stringify(extraParams ?? {}), [extraParams]);
  const filtersKey = useMemo(() => JSON.stringify(tableState.filters ?? {}), [tableState.filters]);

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
  const resetAllCriteria = useCallback(() => {
    const { resetTableFilters, resetTableSorting } = useDataTableStore.getState();
    resetTableFilters(tableId);
    resetTableSorting(tableId);
  }, [tableId]);

  const requestKey = JSON.stringify({
    reloadKey,
    params: {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      ...(sorting.length > 0
        ? { sort: sorting.map((s) => `${s.id}.${s.desc ? "desc" : "asc"}`).join(",") }
        : { sort: "none" }),
      ...(debouncedSearch && { search: debouncedSearch }),
      ...(fromIso && { from: fromIso }),
      ...(toIso && { to: toIso }),
      ...(JSON.parse(filtersKey) as Record<string, string>),
      ...(JSON.parse(extraParamsKey) as Record<string, unknown>),
    },
  });
  // While the next rows load, React keeps rendering with the key that is already on
  // screen, so the table stays in place instead of falling back to its skeleton.
  const shownKey = useDeferredValue(requestKey);
  const loading = shownKey !== requestKey;

  const result: TableResult<TData> = hasHydrated
    ? use(
        readTableRequest(tableId, shownKey, () =>
          fetchData((JSON.parse(shownKey) as { params: Record<string, unknown> }).params),
        ),
      )
    : NO_ROWS;
  const { data, totalCount, error } = result;

  const refresh = useCallback(() => setReloadKey((key) => key + 1), []);

  // Rows kept from an earlier visit show at once, then are read again.
  useEffect(() => {
    if (isTableRequestStale(tableId, shownKey)) refresh();
    // Only when the table is first shown: later keys are always freshly requested.
  }, [tableId]);

  // Rows were removed since this page was chosen: step back to the last page.
  useEffect(() => {
    if (loading || error) return;
    const lastPageIndex = Math.max(0, Math.ceil(totalCount / pagination.pageSize) - 1);
    if (pagination.pageIndex > lastPageIndex) {
      useDataTableStore
        .getState()
        .setTablePagination(tableId, (prev) => ({ ...prev, pageIndex: lastPageIndex }));
    }
  }, [loading, error, totalCount, pagination.pageIndex, pagination.pageSize, tableId]);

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
    dateRange?.from ||
    Object.entries(tableState.filters).some(([k, v]) => {
      if (extraParams && k in extraParams) return false;
      return v !== "all" && v !== "";
    }),
  );

  const selectedRows = useMemo(() => {
    return table.getSelectedRowModel().rows.map((r) => r.original);
  }, [table, rowSelection]);
  const selectedCount = selectedRows.length;

  return {
    table,
    data,
    totalCount,
    loading,
    error,
    hasHydrated,
    search,
    setSearch,
    debouncedSearch,
    dateRange,
    setDateRange,
    sorting,
    setSorting,
    removeSort,
    resetSorting,
    pagination,
    setPagination,
    columnVisibility,
    setColumnVisibility,
    rowSelection,
    setRowSelection,
    selectedRows,
    selectedCount,
    hasActiveSorts,
    hasActiveFilters,
    resetAllCriteria,
    resetAllFilters,
    setFilter,
    filtersHidden: tableState.filtersHidden,
    setFiltersHidden,
    refresh,
    tableState,
  };
}

export type UseDataTableReturn<TData extends RowData> = ReturnType<typeof useDataTable<TData>>;
