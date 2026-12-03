/** Every TanStack Query key in the app, so reads and invalidations cannot drift apart. */
export const queryKeys = {
  /** All cached pages of one table, or of every table when no id is given. */
  dataTable: (tableId?: string) =>
    tableId ? (["data-table", tableId] as const) : (["data-table"] as const),
  filterOptions: (kind: "centers" | "users") => ["filter-options", kind] as const,
  me: ["me"] as const,
  dashboard: (from: string, to: string) => ["dashboard", from, to] as const,
};
