/** Every TanStack Query key in the app, so reads and cache updates cannot drift apart. */
export const queryKeys = {
  /** All cached pages of one table. */
  dataTable: (tableId: string) => ["data-table", tableId] as const,
  filterOptions: (kind: "centers" | "users") => ["filter-options", kind] as const,
  /** Every read of the signed-in user's profile. */
  me: ["me"] as const,
  /** One dialog's own read, so opening the other one doesn't reload the form in this one. */
  myProfile: (dialog: "account" | "settings") => ["me", dialog] as const,
  /** The onboarding panel's factory list. */
  adminFactories: ["admin-factories"] as const,
  /** One factory's admins; under adminFactories, so locking the panel clears it too. */
  factoryAdmins: (factoryId: number) => ["admin-factories", factoryId, "admins"] as const,
  /** Support messages, in the onboarding panel. */
  adminSupport: ["admin-support"] as const,
  dashboard: (from: string, to: string) => ["dashboard", from, to] as const,
};
