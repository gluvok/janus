import type { DataTableFilterConfig, FacetedFilterOption } from "@/components/data-table";
import {
  ArrowDownRight01Icon,
  ArrowUpRight01Icon,
  Building02Icon,
  CircleMinusIcon,
  Layers01Icon,
  UserIcon,
} from "@hugeicons/core-free-icons";
import type { User } from "@/lib/schemas/users";
import { formatUserOptions } from "@/lib/table/filter-helpers";
import type { EntityMode } from "@/stores/use-mode-store";

const ENTRY_TYPE_OPTIONS: FacetedFilterOption[] = [
  { label: "All types", value: "all", icon: Layers01Icon },
  { label: "In", value: "in", icon: ArrowDownRight01Icon },
  { label: "Out", value: "out", icon: ArrowUpRight01Icon },
  { label: "Void", value: "void", icon: CircleMinusIcon },
];

/** The entries table's filters; manual entries can also be filtered by who created them. */
export function entryFilterConfigs(
  mode: EntityMode,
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
