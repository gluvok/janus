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
  UserEdit01Icon,
} from "@hugeicons/core-free-icons";
import { appIcons } from "@/lib/icons";
import { useFilterOptions } from "@/hooks/use-filter-options";
import { formatCenterOptions, formatUserOptions } from "@/lib/table/filter-helpers";
import type { EntityMode } from "@/stores/use-mode-store";
import { changelogColumns } from "./columns";
import type { Changelog } from "@/schemas/changelog";

const ACTION_OPTIONS: FacetedFilterOption[] = [
  { label: "All actions", value: "all", icon: Layers01Icon },
  { label: "Void", value: "void", icon: CircleMinusIcon },
  { label: "Plate correction", value: "plate_correction", icon: Edit01Icon },
];

const ENTRY_TYPE_OPTIONS: FacetedFilterOption[] = [
  { label: "All entry types", value: "all", icon: Layers01Icon },
  { label: "In", value: "in", icon: ArrowDownRight01Icon },
  { label: "Out", value: "out", icon: ArrowUpRight01Icon },
];

/** One page of the mode's changes; no retry, as reads are rate limited. */
async function fetchChangelogs(
  mode: EntityMode,
  params: Record<string, string>,
  signal: AbortSignal,
) {
  const options = { query: params, retry: 0, signal };
  const page =
    mode === "automatic"
      ? await fetch("/api/changelogs/automatic", options)
      : await fetch("/api/changelogs/manual", options);
  return page as { data: Changelog[]; totalCount: number };
}

export function ChangelogDataTable({ mode }: { mode: EntityMode }) {
  // Changes are made by users in both modes, so the user list is always needed.
  const filterOptions = useFilterOptions({ includeUsers: true });

  const dataTable = useDataTable<Changelog>({
    tableId: `${mode}_changelogs`,
    columns: changelogColumns,
    fetchData: (params, signal) => fetchChangelogs(mode, params, signal),
  });

  const filterConfigs: DataTableFilterConfig[] = [
    { key: "action", title: "Action", options: ACTION_OPTIONS, categoryIcon: appIcons.changelog },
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
      searchPlaceholder={`Search ${mode} changelog...`}
      filterConfigs={filterConfigs}
      filtersLoading={filterOptions.loading}
      getRowClassName={(log) => (log.action === "void" ? VOID_ROW_CLASS : undefined)}
    />
  );
}
