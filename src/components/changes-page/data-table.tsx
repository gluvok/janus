import { fetch } from "void/client";
import {
  DataTableLayout,
  useDataTable,
  VOID_ROW_CLASS,
  type FacetedFilterOption,
  type DataTableFilterConfig,
} from "@/components/data-table";
import {
  ArrowDownRight01Icon,
  ArrowUpRight01Icon,
  Building02Icon,
  CircleMinusIcon,
  Edit01Icon,
  Layers01Icon,
  Unlink02Icon,
  UserEdit01Icon,
} from "@hugeicons/core-free-icons";
import { appIcons } from "@/lib/icons";
import { useFilterOptions } from "@/hooks/use-filter-options";
import { formatCenterOptions, formatUserOptions } from "@/lib/table/filter-helpers";
import type { EntityMode } from "@/stores/use-mode-store";
import { changesColumns } from "./columns";
import type { Changes } from "@/schemas/changes";

const ACTION_OPTIONS: FacetedFilterOption[] = [
  { label: "All actions", value: "all", icon: Layers01Icon },
  { label: "Void", value: "void", icon: CircleMinusIcon },
  { label: "Plate correction", value: "plate_correction", icon: Edit01Icon },
];

/** Only automatic weighments are split, by a plate correction on one of their entries. */
const SPLIT_OPTION: FacetedFilterOption = { label: "Split", value: "split", icon: Unlink02Icon };

const ENTRY_TYPE_OPTIONS: FacetedFilterOption[] = [
  { label: "All entry types", value: "all", icon: Layers01Icon },
  { label: "In", value: "in", icon: ArrowDownRight01Icon },
  { label: "Out", value: "out", icon: ArrowUpRight01Icon },
];

/** One page of the mode's changes; no retry, as reads are rate limited. */
async function fetchChanges(mode: EntityMode, params: Record<string, string>, signal: AbortSignal) {
  const options = { query: params, retry: 0, signal };
  const page =
    mode === "automatic"
      ? await fetch("/api/changes/automatic", options)
      : await fetch("/api/changes/manual", options);
  return page as { data: Changes[]; total_count: number };
}

export function ChangesDataTable({ mode }: { mode: EntityMode }) {
  // Changes are made by users in both modes, so the user list is always needed.
  const filterOptions = useFilterOptions({ includeUsers: true });

  const dataTable = useDataTable<Changes>({
    tableId: `${mode}_changes`,
    columns: changesColumns,
    fetchData: (params, signal) => fetchChanges(mode, params, signal),
  });

  const filterConfigs: DataTableFilterConfig[] = [
    {
      key: "action",
      title: "Action",
      options: mode === "automatic" ? [...ACTION_OPTIONS, SPLIT_OPTION] : ACTION_OPTIONS,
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
      options: formatCenterOptions(filterOptions.centers, "Centers"),
      categoryIcon: Building02Icon,
    },
    {
      key: "actor_id",
      title: "User",
      options: formatUserOptions(filterOptions.users, "Users"),
      categoryIcon: UserEdit01Icon,
    },
  ];

  return (
    <DataTableLayout
      instance={dataTable}
      searchPlaceholder={`Search ${mode} changes...`}
      filterConfigs={filterConfigs}
      filtersLoading={filterOptions.loading}
      getRowClassName={(log) => (log.action === "plate_correction" ? undefined : VOID_ROW_CLASS)}
    />
  );
}
