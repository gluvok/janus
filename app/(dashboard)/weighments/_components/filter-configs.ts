import type { DataTableFilterConfig, FacetedFilterOption } from "@/components/data-table";
import {
  ArrowDownRight01Icon,
  ArrowUpRight01Icon,
  Building02Icon,
  Building03Icon,
  CircleMinusIcon,
  Layers01Icon,
  Unlink02Icon,
  UserArrowLeftRightIcon,
  UserCheck01Icon,
} from "@hugeicons/core-free-icons";
import type { User } from "@/lib/schemas/users";
import { formatUserOptions } from "@/lib/table/filter-helpers";
import type { EntityMode } from "@/stores/use-mode-store";

const WEIGHMENT_TYPE_OPTIONS: FacetedFilterOption[] = [
  { label: "All types", value: "all", icon: Layers01Icon },
  { label: "Inbound", value: "inbound", icon: ArrowDownRight01Icon },
  { label: "Outbound", value: "outbound", icon: ArrowUpRight01Icon },
  { label: "Void", value: "void", icon: CircleMinusIcon },
];

/** Only a plate correction on an automatic entry splits a weighment. */
const SPLIT_OPTION: FacetedFilterOption = { label: "Split", value: "split", icon: Unlink02Icon };

/** The weighments table's filters; manual weighments can also be filtered by their creators. */
export function weighmentFilterConfigs(
  mode: EntityMode,
  inCenterOptions: FacetedFilterOption[],
  outCenterOptions: FacetedFilterOption[],
  users: Array<Pick<User, "id" | "name">>,
): DataTableFilterConfig[] {
  const filterConfigs: DataTableFilterConfig[] = [
    {
      key: "type",
      title: "Type",
      options:
        mode === "automatic" ? [...WEIGHMENT_TYPE_OPTIONS, SPLIT_OPTION] : WEIGHMENT_TYPE_OPTIONS,
      categoryIcon: Layers01Icon,
    },
    {
      key: "in_center_id",
      title: "In Center",
      options: inCenterOptions,
      categoryIcon: Building02Icon,
    },
    {
      key: "out_center_id",
      title: "Out Center",
      options: outCenterOptions,
      categoryIcon: Building03Icon,
    },
  ];
  if (mode === "manual") {
    filterConfigs.push(
      {
        key: "in_creator_id",
        title: "In Creator",
        options: formatUserOptions(users, "In Creators"),
        categoryIcon: UserCheck01Icon,
      },
      {
        key: "out_creator_id",
        title: "Out Creator",
        options: formatUserOptions(users, "Out Creators"),
        categoryIcon: UserArrowLeftRightIcon,
      },
    );
  }
  return filterConfigs;
}
