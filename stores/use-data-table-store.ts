import { useEffect, useState } from "react";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type {
  ColumnVisibilityState,
  SortingState,
  PaginationState,
  Updater,
} from "@tanstack/react-table";
import {
  type TableItemState,
  type TableId,
  TABLE_STRATEGIES,
  DEFAULT_TABLE_ITEM_STATE,
} from "@/lib/table-strategy";

export type { TableItemState };
export { DEFAULT_TABLE_ITEM_STATE };

function resolveUpdater<T>(updaterOrValue: Updater<T>, previousValue: T): T {
  return typeof updaterOrValue === "function"
    ? (updaterOrValue as (old: T) => T)(previousValue)
    : updaterOrValue;
}

export function getDefaultTableState(tableId: string): TableItemState {
  return TABLE_STRATEGIES[tableId as TableId]?.defaultState ?? DEFAULT_TABLE_ITEM_STATE;
}

interface DataTableStoreState {
  tables: Record<string, TableItemState>;

  setTableSearch: (tableId: string, search: string) => void;
  setTableFilter: (tableId: string, key: string, value: string) => void;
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

      setTableFilter: (tableId, key, value) =>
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
              pagination: { ...prev.pagination, pageIndex: 0 },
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
      storage: createJSONStorage(() =>
        typeof window !== "undefined"
          ? window.localStorage
          : {
              getItem: () => null,
              setItem: () => {},
              removeItem: () => {},
            },
      ),
      partialize: (state) => ({ tables: state.tables }),
      skipHydration: true,
      merge: (persistedState, currentState) => {
        const persisted = persistedState as Partial<DataTableStoreState> | undefined;
        if (!persisted?.tables || typeof persisted.tables !== "object") {
          return currentState;
        }
        const mergedTables: Record<string, TableItemState> = {};
        for (const [tableId, tableState] of Object.entries(persisted.tables)) {
          if (!tableState) continue;
          const defaultState = getDefaultTableState(tableId);
          mergedTables[tableId] = {
            ...defaultState,
            ...tableState,
            pagination: {
              ...defaultState.pagination,
              ...tableState.pagination,
            },
            columnVisibility: {
              ...defaultState.columnVisibility,
              ...tableState.columnVisibility,
            },
            filters: tableState.filters ?? defaultState.filters,
          };
        }
        return {
          ...currentState,
          tables: mergedTables,
        };
      },
    },
  ),
);

export function useTableHydrated(): boolean {
  // Pages mount after the boot screen has loaded saved state, so this is normally true at once.
  const [hydrated, setHydrated] = useState(() => useDataTableStore.persist.hasHydrated());

  useEffect(() => {
    const unsubHydrate = useDataTableStore.persist.onHydrate(() => setHydrated(false));
    const unsubFinishHydration = useDataTableStore.persist.onFinishHydration(() =>
      setHydrated(true),
    );

    if (useDataTableStore.persist.hasHydrated()) {
      setHydrated(true);
    } else {
      void useDataTableStore.persist.rehydrate();
    }

    return () => {
      unsubHydrate();
      unsubFinishHydration();
    };
  }, []);

  return hydrated;
}
