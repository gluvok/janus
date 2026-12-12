import { create } from "zustand";
import { persist } from "zustand/middleware";
import type {
  ColumnVisibilityState,
  SortingState,
  PaginationState,
  Updater,
} from "@tanstack/react-table";
import { getDefaultTableState, type TableItemState } from "@/lib/table/strategy";
import { browserStorage } from "../browser-storage";
import { mergePersistedTables } from "./merge-persisted";

function resolveUpdater<T>(updaterOrValue: Updater<T>, previousValue: T): T {
  return typeof updaterOrValue === "function"
    ? (updaterOrValue as (old: T) => T)(previousValue)
    : updaterOrValue;
}

interface DataTableStoreState {
  tables: Record<string, TableItemState>;

  setTableSearch: (tableId: string, search: string) => void;
  /** `keepPage` is for tidying a saved choice whose rows don't change, e.g. a removed id. */
  setTableFilter: (
    tableId: string,
    key: string,
    value: string,
    options?: { keepPage?: boolean },
  ) => void;
  setTableDateRange: (
    tableId: string,
    dateRange: { from?: string; to?: string } | undefined,
  ) => void;
  setTableSorting: (tableId: string, updaterOrValue: Updater<SortingState>) => void;
  removeTableSort: (tableId: string, columnId: string) => void;
  resetTableSorting: (tableId: string) => void;
  setTablePagination: (tableId: string, updaterOrValue: Updater<PaginationState>) => void;
  setTableColumnVisibility: (
    tableId: string,
    updaterOrValue: Updater<ColumnVisibilityState>,
  ) => void;
  resetTableFilters: (tableId: string) => void;
  setTableFiltersHidden: (tableId: string, filtersHidden: boolean) => void;
}

function updateTableState(
  state: DataTableStoreState,
  tableId: string,
  updater: (prev: TableItemState) => Partial<TableItemState>,
): { tables: Record<string, TableItemState> } {
  const prev = state.tables[tableId] ?? getDefaultTableState(tableId);
  const nextTables = {
    ...state.tables,
    [tableId]: {
      ...prev,
      ...updater(prev),
    },
  };
  return { tables: nextTables };
}

export const useDataTableStore = create<DataTableStoreState>()(
  persist(
    (set) => ({
      tables: {},

      setTableSearch: (tableId, search) =>
        set((state) =>
          updateTableState(state, tableId, (prev) => ({
            search,
            pagination: { ...prev.pagination, pageIndex: 0 },
          })),
        ),

      setTableFilter: (tableId, key, value, options) =>
        set((state) =>
          updateTableState(state, tableId, (prev) => {
            const updatedFilters = { ...prev.filters };
            if (value === "all" || !value) {
              delete updatedFilters[key];
            } else {
              updatedFilters[key] = value;
            }
            return {
              filters: updatedFilters,
              pagination: options?.keepPage
                ? prev.pagination
                : { ...prev.pagination, pageIndex: 0 },
            };
          }),
        ),

      setTableDateRange: (tableId, dateRange) =>
        set((state) =>
          updateTableState(state, tableId, (prev) => ({
            dateRange,
            pagination: { ...prev.pagination, pageIndex: 0 },
          })),
        ),

      setTableSorting: (tableId, updaterOrValue) =>
        set((state) =>
          updateTableState(state, tableId, (prev) => ({
            sorting: resolveUpdater(updaterOrValue, prev.sorting),
            pagination: { ...prev.pagination, pageIndex: 0 },
          })),
        ),

      removeTableSort: (tableId, columnId) =>
        set((state) =>
          updateTableState(state, tableId, (prev) => ({
            sorting: prev.sorting.filter((s) => s.id !== columnId),
            pagination: { ...prev.pagination, pageIndex: 0 },
          })),
        ),

      resetTableSorting: (tableId) =>
        set((state) =>
          updateTableState(state, tableId, (prev) => ({
            sorting: [],
            pagination: { ...prev.pagination, pageIndex: 0 },
          })),
        ),

      setTablePagination: (tableId, updaterOrValue) =>
        set((state) =>
          updateTableState(state, tableId, (prev) => ({
            pagination: resolveUpdater(updaterOrValue, prev.pagination),
          })),
        ),

      setTableColumnVisibility: (tableId, updaterOrValue) =>
        set((state) =>
          updateTableState(state, tableId, (prev) => ({
            columnVisibility: resolveUpdater(updaterOrValue, prev.columnVisibility),
          })),
        ),

      resetTableFilters: (tableId) =>
        set((state) =>
          updateTableState(state, tableId, (prev) => ({
            search: "",
            filters: {},
            dateRange: undefined,
            pagination: { ...prev.pagination, pageIndex: 0 },
          })),
        ),

      setTableFiltersHidden: (tableId, filtersHidden) =>
        set((state) => updateTableState(state, tableId, () => ({ filtersHidden }))),
    }),
    {
      name: "mesto_tables_state",
      storage: browserStorage(),
      partialize: (state) => ({ tables: state.tables }),
      skipHydration: true,
      merge: mergePersistedTables,
    },
  ),
);
