import { getDefaultTableState, type TableItemState } from "@/lib/table/strategy";

/**
 * Restores saved table state over the defaults, slice by slice, so a setting added since the
 * state was saved keeps its default.
 */
export function mergePersistedTables<S extends { tables: Record<string, TableItemState> }>(
  persistedState: unknown,
  currentState: S,
): S {
  const persisted = persistedState as Partial<S> | undefined;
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
}
