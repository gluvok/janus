import { queryOptions, usePrefetchQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { fetch } from "void/client";

import { queryKeys } from "@/lib/query-keys";

/** Centers have numeric ids; users have the string ids Better Auth gives them. */
interface FilterOptionById {
  centers: { id: number; name: string };
  users: { id: string; name: string };
}
type OptionKind = keyof FilterOptionById;
type FilterOption<K extends OptionKind = OptionKind> = FilterOptionById[K];

const NO_OPTIONS: never[] = [];

// Every row of one list, by name. Reads are rate limited, so a failure is not retried here.
const ALL_BY_NAME = { all: "true", sort: "name.asc" };

async function fetchOptions<K extends OptionKind>(
  kind: K,
  signal: AbortSignal,
): Promise<FilterOption<K>[]> {
  const options = { query: ALL_BY_NAME, retry: 0, signal };
  // The two routes answer `{ data: rows }`, but each row carries more than a filter needs.
  const { data } =
    kind === "centers" ? await fetch("/api/centers", options) : await fetch("/api/users", options);
  return data.map(({ id, name }) => ({ id, name })) as FilterOption<K>[];
}

const filterOptionsQuery = <K extends OptionKind>(kind: K) =>
  queryOptions({
    queryKey: queryKeys.filterOptions(kind),
    queryFn: ({ signal }) => fetchOptions(kind, signal),
    // Users and centers change: every table that mounts fetches the list again. The last list
    // is kept so the filters show at once while that fetch runs, and if it fails.
    gcTime: Infinity,
  });

/** One list for the table filters. Every filter on screen shares a single request. */
function useOptions<K extends OptionKind>(kind: K, enabled: boolean) {
  const query = useQuery({ ...filterOptionsQuery(kind), enabled });
  return {
    options: query.data ?? (NO_OPTIONS as FilterOption<K>[]),
    // Only until the first fetch settles: later fetches, a retry of a failed one included, run
    // quietly. A failed load is not fatal: the filters show with whatever lists did arrive.
    loading: enabled && !query.isFetched,
  };
}

/**
 * Center (and optionally user) lists for table filters. `loading` stays true until every
 * requested list has been fetched once, so a table can hold its filter row back instead of
 * flashing "All centers" over a saved choice. Only a list whose first fetch failed can still
 * flash that way, while it is retried.
 */
export function useFilterOptions({ includeUsers }: { includeUsers: boolean }): {
  centers: FilterOption<"centers">[];
  users: FilterOption<"users">[];
  loading: boolean;
} {
  const centers = useOptions("centers", true);
  const users = useOptions("users", includeUsers);
  return {
    centers: centers.options,
    users: users.options,
    loading: centers.loading || users.loading,
  };
}

/**
 * Starts both lists loading as soon as the app shell is up, before any table asks, so the first
 * table opened usually finds them ready. A failure is left for that table to retry.
 */
export function usePrefetchFilterOptions() {
  usePrefetchQuery(filterOptionsQuery("centers"));
  usePrefetchQuery(filterOptionsQuery("users"));
}

const byName = (a: FilterOption, b: FilterOption) => a.name.localeCompare(b.name);

/**
 * For screens that rename a center or change the users: patches the cached list from the
 * saved record, so the filters on screen follow the change without fetching again. A list that
 * isn't cached yet is left alone; it is fetched when the dashboard opens or a table needs it.
 */
export function useUpdateFilterOptions<K extends OptionKind>(
  kind: K,
): {
  upsert: (record: FilterOption<K>) => void;
  remove: (ids: FilterOption<K>["id"][]) => void;
} {
  const queryClient = useQueryClient();
  const { queryKey } = filterOptionsQuery(kind);
  return {
    upsert: ({ id, name }) =>
      queryClient.setQueryData<FilterOption<K>[]>(queryKey, (list) =>
        list
          ? ([...list.filter((o) => o.id !== id), { id, name }] as FilterOption<K>[]).sort(byName)
          : list,
      ),
    remove: (ids) =>
      queryClient.setQueryData<FilterOption<K>[]>(queryKey, (list) =>
        list?.filter((o) => !ids.includes(o.id)),
      ),
  };
}
