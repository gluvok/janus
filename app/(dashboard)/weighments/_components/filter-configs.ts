import type { DataTableFilterConfig } from "@/components/data-table";
import {
  Building02Icon,
  Building03Icon,
  Layers01Icon,
  UserArrowLeftRightIcon,
  UserCheck01Icon,
} from "@hugeicons/core-free-icons";
import { WEIGHMENT_TYPE_META } from "@/lib/record-types";
import type { User } from "@/lib/schemas/users";
import {
  formatEntityOptions,
  formatTypeOptions,
  type FacetedFilterOption,
} from "@/lib/table/filter-helpers";
import type { OperationalMode } from "@/lib/rbac";

const WEIGHMENT_TYPE_OPTIONS = {
  // Only a plate correction on an automatic entry splits a weighment.
  automatic: formatTypeOptions(WEIGHMENT_TYPE_META, ["inbound", "outbound", "void", "split"]),
  manual: formatTypeOptions(WEIGHMENT_TYPE_META, ["inbound", "outbound", "void"]),
};

/** The weighments table's filters; manual weighments can also be filtered by their creators. */
export function weighmentFilterConfigs(
  mode: OperationalMode,
  centerOptions: FacetedFilterOption[],
  users: Array<Pick<User, "id" | "name">>,
): DataTableFilterConfig[] {
  const filterConfigs: DataTableFilterConfig[] = [
    {
      key: "type",
      title: "Type",
      options: WEIGHMENT_TYPE_OPTIONS[mode],
      categoryIcon: Layers01Icon,
    },
    {
      key: "in_center_id",
      title: "In Center",
      options: centerOptions,
      categoryIcon: Building02Icon,
    },
    {
      key: "out_center_id",
      title: "Out Center",
      options: centerOptions,
      categoryIcon: Building03Icon,
    },
  ];
  if (mode === "manual") {
    filterConfigs.push(
      {
        key: "in_creator_id",
        title: "In Creator",
        options: formatEntityOptions(users),
        categoryIcon: UserCheck01Icon,
      },
      {
        key: "out_creator_id",
        title: "Out Creator",
        options: formatEntityOptions(users),
        categoryIcon: UserArrowLeftRightIcon,
      },
    );
  }
  return filterConfigs;
}
