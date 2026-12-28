import { getDefaultTableState, type TableItemState } from "@/lib/table/defaults";

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * Restores saved table state over the defaults, slice by slice, so a setting added since the
 * state was saved keeps its default.
 */
export function mergePersistedTables<S extends { tables: Record<string, TableItemState> }>(
  persistedState: unknown,
  currentState: S,
): S {
  const persisted = isPlainObject(persistedState) ? (persistedState as Partial<S>) : undefined;
  if (!isPlainObject(persisted?.tables)) {
    return currentState;
  }
  const mergedTables: Record<string, TableItemState> = {};
  for (const [tableId, rawTableState] of Object.entries(persisted.tables)) {
    if (!isPlainObject(rawTableState)) continue;
    const tableState = rawTableState as Partial<TableItemState>;
    const defaultState = getDefaultTableState(tableId);
    const rawPagination = isPlainObject(tableState.pagination)
      ? (tableState.pagination as Partial<TableItemState["pagination"]>)
      : undefined;
    const pageIndex =
      typeof rawPagination?.pageIndex === "number" &&
      Number.isInteger(rawPagination.pageIndex) &&
      rawPagination.pageIndex >= 0
        ? rawPagination.pageIndex
        : defaultState.pagination.pageIndex;
    const pageSize =
      typeof rawPagination?.pageSize === "number" &&
      Number.isInteger(rawPagination.pageSize) &&
      rawPagination.pageSize > 0
        ? rawPagination.pageSize
        : defaultState.pagination.pageSize;

    mergedTables[tableId] = {
      ...defaultState,
      ...tableState,
      pagination: { pageIndex, pageSize },
      columnVisibility: {
        ...defaultState.columnVisibility,
        ...(isPlainObject(tableState.columnVisibility) ? tableState.columnVisibility : undefined),
      },
      filters: isPlainObject(tableState.filters) ? tableState.filters : defaultState.filters,
    };
  }
  return {
    ...currentState,
    tables: mergedTables,
  };
}
