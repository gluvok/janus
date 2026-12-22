import type { DataTableFilterConfig } from "@/components/data-table";
import { Building02Icon, Layers01Icon, UserIcon } from "@hugeicons/core-free-icons";
import { ENTRY_TYPE_META } from "@/lib/record-types";
import { ENTRY_TYPES } from "@/lib/schemas/entries";
import type { User } from "@/lib/schemas/users";
import {
  formatTypeOptions,
  formatUserOptions,
  type FacetedFilterOption,
} from "@/lib/table/filter-helpers";
import type { OperationalMode } from "@/lib/rbac";

const ENTRY_TYPE_OPTIONS = formatTypeOptions(ENTRY_TYPE_META, ENTRY_TYPES, "All types");

/** The entries table's filters; manual entries can also be filtered by who created them. */
export function entryFilterConfigs(
  mode: OperationalMode,
  centerOptions: FacetedFilterOption[],
  users: Array<Pick<User, "id" | "name">>,
): DataTableFilterConfig[] {
  const filterConfigs: DataTableFilterConfig[] = [
    { key: "type", title: "Type", options: ENTRY_TYPE_OPTIONS, categoryIcon: Layers01Icon },
    { key: "center_id", title: "Center", options: centerOptions, categoryIcon: Building02Icon },
  ];
  if (mode === "manual") {
    filterConfigs.push({
      key: "creator_id",
      title: "Creator",
      options: formatUserOptions(users, "Creators"),
      categoryIcon: UserIcon,
    });
  }
  return filterConfigs;
}
