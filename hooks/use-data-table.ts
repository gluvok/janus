"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  fetchData: (params: Record<string, unknown>) => Promise<{ data: TData[]; totalCount: number }>;
  extraParams?: Record<string, unknown>;
  meta?: TableMeta<DataTableFeatures, TData>;
  enabled?: boolean;
  initialData?: { data: TData[]; totalCount: number };
}

export function endpointFetcher<TData>(endpoint: string) {
  return async (
    params: Record<string, unknown>,
  ): Promise<{ data: TData[]; totalCount: number }> => {
    const res = await http.get<{ data: TData[]; totalCount: number }>(endpoint, { params });
    return res.data;
  };
}

export function useDataTable<TData extends RowData>({
  tableId,
  columns,
  fetchData,
  extraParams,
  meta,
  enabled = true,
  initialData,
}: UseDataTableOptions<TData>) {
  const hasHydrated = useTableHydrated();
  const storedTableState = useDataTableStore((s) => s.tables[tableId]);
  const tableState = storedTableState ?? getDefaultTableState(tableId);

  const [data, setData] = useState<TData[]>(initialData?.data ?? []);
  const [totalCount, setTotalCount] = useState<number>(initialData?.totalCount ?? 0);
  const [loading, setLoading] = useState<boolean>(enabled && !initialData);
  const [error, setError] = useState<string | null>(null);
  const consumedInitialDataRef = useRef<typeof initialData>(undefined);
  const requestIdRef = useRef<number>(0);

  // Sync state synchronously during render when initialData changes to eliminate 1-frame empty table flash
  const [prevInitialData, setPrevInitialData] = useState(initialData);
  if (initialData && initialData !== prevInitialData) {
    setPrevInitialData(initialData);
    setData(initialData.data);
    setTotalCount(initialData.totalCount);
    setLoading(false);
  }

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

  const fetchDataRef = useRef(fetchData);
  useEffect(() => {
    fetchDataRef.current = fetchData;
  }, [fetchData]);

  // Data fetching routine with sequence counter to prevent race conditions
  const fetchTableData = useCallback(async () => {
    const activeSearch = debouncedSearch;
    const parsedFilters = JSON.parse(filtersKey) as Record<string, string>;
    const parsedExtraParams = JSON.parse(extraParamsKey) as Record<string, unknown>;

    const queryParams: Record<string, unknown> = {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      ...(sorting.length > 0
        ? { sort: sorting.map((s) => `${s.id}.${s.desc ? "desc" : "asc"}`).join(",") }
        : { sort: "none" }),
      ...(activeSearch && { search: activeSearch }),
      ...(fromIso && { from: fromIso }),
      ...(toIso && { to: toIso }),
      ...parsedFilters,
      ...parsedExtraParams,
    };

    const currentRequestId = ++requestIdRef.current;
    setLoading(true);
    setError(null);

    try {
      const res = await fetchDataRef.current(queryParams);
      if (currentRequestId === requestIdRef.current) {
        setData(res.data ?? []);
        setTotalCount(res.totalCount ?? 0);
        // Rows were removed since this page was chosen: step back to the last page.
        const lastPageIndex = Math.max(
          0,
          Math.ceil((res.totalCount ?? 0) / pagination.pageSize) - 1,
        );
        if (pagination.pageIndex > lastPageIndex) {
          useDataTableStore
            .getState()
            .setTablePagination(tableId, (prev) => ({ ...prev, pageIndex: lastPageIndex }));
        }
      }
    } catch (err) {
      if (currentRequestId === requestIdRef.current) {
        setError(getErrorMessage(err, "An unexpected error occurred."));
      }
    } finally {
      if (currentRequestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [
    pagination.pageIndex,
    pagination.pageSize,
    sorting,
    debouncedSearch,
    fromIso,
    toIso,
    filtersKey,
    extraParamsKey,
    tableId,
  ]);

  useEffect(() => {
    if (!hasHydrated || !enabled) return;
    if (initialData && consumedInitialDataRef.current !== initialData) {
      consumedInitialDataRef.current = initialData;
      return;
    }
    fetchTableData();
  }, [hasHydrated, enabled, initialData, fetchTableData]);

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
    setData,
    setTotalCount,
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
    refresh: fetchTableData,
    tableState,
  };
}

export type UseDataTableReturn<TData extends RowData> = ReturnType<typeof useDataTable<TData>>;
