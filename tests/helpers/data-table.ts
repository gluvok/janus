import { useDataTableStore } from "@/stores/data-table";

export const TABLE_ID = "centers" as const;

/** Forgets every table's saved state, in memory and in localStorage. */
export function resetDataTableStore() {
  localStorage.clear();
  useDataTableStore.setState({ tables: {} });
}
