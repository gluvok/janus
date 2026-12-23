import { useTable, type RowData, type TableMeta, type TableOptions } from "@tanstack/react-table";
import { DataTableColumnHeader } from "@/components/data-table/column-header";
import { features, type DataTableFeatures } from "@/components/data-table/features";
import { useDebounce } from "@/hooks/use-debounce";
import { fromStoredRange } from "@/lib/table/date-range";
import { getDefaultTableState } from "@/lib/table/defaults";
import { useDataTableStore } from "@/stores/data-table";
import { buildQueryParams } from "./build-query-params";
import { getRowId } from "./get-row-id";
import { tableActions } from "./table-actions";
import { useClampPage } from "./use-clamp-page";
import { useSelectionReset } from "./use-selection-reset";
import { useTableQuery, type TableFetcher } from "./use-table-query";

interface UseDataTableOptions<TData extends RowData> {
  tableId: string;
  columns: TableOptions<DataTableFeatures, TData>["columns"];
  fetchData: TableFetcher<TData>;
  meta?: TableMeta<DataTableFeatures, TData>;
}

export function useDataTable<TData extends RowData>({
  tableId,
  columns,
  fetchData,
  meta,
}: UseDataTableOptions<TData>) {
  const storedTableState = useDataTableStore((s) => s.tables[tableId]);
  const tableState = storedTableState ?? getDefaultTableState(tableId);
  const { search, sorting, pagination, columnVisibility, filters } = tableState;
  const fromIso = tableState.dateRange?.from;
  const toIso = tableState.dateRange?.to;
  const dateRange = fromStoredRange(tableState.dateRange);

  // The filters are serialized, so the selection resets when their values change, not their
  // object's identity.
  const [rowSelection, setRowSelection] = useSelectionReset(
    `${pagination.pageIndex}\0${search}\0${JSON.stringify(filters)}\0${fromIso ?? ""}\0${toIso ?? ""}`,
  );

  const debouncedSearch = useDebounce(search);

  const {
    setFilter,
    setDateRange,
    setSorting,
    removeSort,
    resetSorting,
    setPagination,
    setColumnVisibility,
    resetAllFilters,
  } = tableActions(tableId);

  const { data, totalCount, isPrevious, freshCount, loading, isRefreshing, error, refresh } =
    useTableQuery({
      tableId,
      fetchData,
      queryParams: buildQueryParams({
        pagination,
        sorting,
        search: debouncedSearch,
        from: fromIso,
        to: toIso,
        filters,
      }),
      // Typing resets the page at once but the search itself is debounced: wait for it, or a page
      // past the first would fetch twice (old search, then new).
      enabled: search === debouncedSearch,
    });

  // The store drops a filter set back to "all", so any saved one is active.
  const hasActiveFilters = Boolean(tableState.dateRange?.from) || Object.keys(filters).length > 0;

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

  const selectedRows = table.getSelectedRowModel().rows.map((r) => r.original);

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
    removeSort,
    resetSorting,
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
