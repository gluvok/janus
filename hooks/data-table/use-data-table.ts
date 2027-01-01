import { useMemo } from "react";
import { useTable, type RowData, type TableMeta, type TableOptions } from "@tanstack/react-table";
import { DataTableColumnHeader } from "@/components/data-table/column-header";
import { features, type DataTableFeatures } from "@/components/data-table/features";
import { useDebounce } from "@/hooks/use-debounce";
import { useToday } from "@/hooks/use-today";
import { fromStoredRange, refreshStoredRange } from "@/lib/table/date-range";
import { getDefaultTableState, type TableId } from "@/lib/table/defaults";
import { useDataTableStore } from "@/stores/data-table";
import { buildQueryParams } from "./build-query-params";
import { getRowId } from "./get-row-id";
import { tableActions } from "./table-actions";
import { useClampPage } from "./use-clamp-page";
import { useSelectionReset } from "./use-selection-reset";
import { useTableQuery, type TableFetcher } from "./use-table-query";

interface UseDataTableOptions<TData extends RowData> {
  tableId: TableId;
  columns: TableOptions<DataTableFeatures, TData>["columns"];
  fetchData: TableFetcher<TData>;
  meta?: TableMeta<DataTableFeatures, TData>;
}

const NO_ROWS: never[] = [];

export function useDataTable<TData extends RowData>({
  tableId,
  columns,
  fetchData,
  meta,
}: UseDataTableOptions<TData>) {
  const storedTableState = useDataTableStore((s) => s.tables[tableId]);
  const tableState = storedTableState ?? getDefaultTableState(tableId);
  const { search, sorting, pagination, columnVisibility, filters } = tableState;
  const storedRange = refreshStoredRange(tableState.dateRange, useToday());
  const fromIso = storedRange?.from;
  const toIso = storedRange?.to;
  const dateRange = fromStoredRange(fromIso || toIso ? { from: fromIso, to: toIso } : undefined);

  // Serialize filters, sorting, and pageSize so selection resets whenever visible rows change.
  const sortKey = sorting.map((s) => `${s.id}:${s.desc ? 1 : 0}`).join(",");
  const filterKey = Object.entries(filters)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
  const [rowSelection, setRowSelection] = useSelectionReset(
    `${pagination.pageIndex}\0${pagination.pageSize}\0${sortKey}\0${search}\0${filterKey}\0${fromIso ?? ""}\0${toIso ?? ""}`,
  );

  const debouncedSearch = useDebounce(search);

  const {
    setFilter,
    setDateRange,
    setSorting,
    setPagination,
    setColumnVisibility,
    resetAllFilters,
  } = useMemo(() => tableActions(tableId), [tableId]);

  const queryParams = useMemo(
    () =>
      buildQueryParams({
        pagination,
        sorting,
        search: debouncedSearch,
        from: fromIso,
        to: toIso,
        filters,
      }),
    [pagination, sorting, debouncedSearch, fromIso, toIso, filters],
  );

  const { data, totalCount, isPrevious, freshCount, loading, isRefreshing, error, refresh } =
    useTableQuery({
      tableId,
      fetchData,
      queryParams,
      // Typing resets the page at once but the search itself is debounced: wait for it, or a page
      // past the first would fetch twice (old search, then new).
      enabled: search === debouncedSearch,
    });

  // The store drops a filter set back to "all", so any saved one is active.
  const hasActiveFilters = Boolean(fromIso || toIso) || Object.keys(filters).length > 0;

  useClampPage(pagination, freshCount, setPagination);

  const table = useTable({
    features,
    data,
    columns,
    // Columns that render their own header (select, actions) override this.
    defaultColumn: { header: DataTableColumnHeader },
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

  const selectedModelRows = table.getSelectedRowModel().rows;
  const selectedRows =
    selectedModelRows.length === 0 ? NO_ROWS : selectedModelRows.map((r) => r.original);

  return {
    table,
    data,
    loading,
    isRefreshing,
    error,
    dateRange,
    setDateRange,
    sorting,
    setSorting,
    setRowSelection,
    selectedRows,
    hasMultipleSorts: sorting.length > 1,
    hasActiveFilters,
    /** Nothing was recorded at all, as opposed to a search or filter that matched nothing. */
    hasNoRecords:
      totalCount === 0 && !isPrevious && !search && !debouncedSearch && !hasActiveFilters,
    resetAllFilters,
    setFilter,
    refresh,
    tableState,
  };
}

export type UseDataTableReturn<TData extends RowData> = ReturnType<typeof useDataTable<TData>>;
