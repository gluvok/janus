import type { DataTableFilterConfig } from "@/components/data-table";
import { Building02Icon, Layers01Icon, UserEdit01Icon } from "@hugeicons/core-free-icons";
import { appIcons } from "@/lib/icons";
import type { OperationalMode } from "@/lib/rbac";
import { CHANGE_ACTION_META, ENTRY_TYPE_META } from "@/lib/record-types";
import type { Center } from "@/lib/schemas/centers";
import type { User } from "@/lib/schemas/users";
import {
  formatCenterOptions,
  formatTypeOptions,
  formatUserOptions,
} from "@/lib/table/filter-helpers";

const ACTION_OPTIONS = {
  // Only automatic weighments are split, by a plate correction on one of their entries.
  automatic: formatTypeOptions(
    CHANGE_ACTION_META,
    ["void", "plate_correction", "split"],
    "All actions",
  ),
  manual: formatTypeOptions(CHANGE_ACTION_META, ["void", "plate_correction"], "All actions"),
};

const ENTRY_TYPE_OPTIONS = formatTypeOptions(ENTRY_TYPE_META, ["in", "out"], "All entry types");

/** The changes table's filters; changes are made by users in both modes. */
export function changeFilterConfigs(
  mode: OperationalMode,
  centers: Array<Pick<Center, "id" | "name">>,
  users: Array<Pick<User, "id" | "name">>,
): DataTableFilterConfig[] {
  return [
    {
      key: "action",
      title: "Action",
      options: ACTION_OPTIONS[mode],
      categoryIcon: appIcons.changes,
    },
    {
      key: "entry_type",
      title: "Entry Type",
      options: ENTRY_TYPE_OPTIONS,
      categoryIcon: Layers01Icon,
    },
    {
      key: "center_id",
      title: "Center",
      options: formatCenterOptions(centers, "Centers"),
      categoryIcon: Building02Icon,
    },
    {
      key: "actor_id",
      title: "User",
      options: formatUserOptions(users, "Users"),
      categoryIcon: UserEdit01Icon,
    },
  ];
}
