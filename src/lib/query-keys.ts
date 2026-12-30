/** Every TanStack Query key in the app, so reads and cache updates cannot drift apart. */
export const queryKeys = {
  /** All cached pages of one table. */
  dataTable: (tableId: string) => ["data-table", tableId] as const,
  filterOptions: (kind: "centers" | "users") => ["filter-options", kind] as const,
  me: ["me"] as const,
  /** The onboarding panel's factory list. */
  adminFactories: ["admin-factories"] as const,
  dashboard: (from: string, to: string) => ["dashboard", from, to] as const,
};
