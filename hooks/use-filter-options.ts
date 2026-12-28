import { queryOptions, usePrefetchQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { http } from "@/lib/http";
import { queryKeys } from "@/lib/query-keys";

type OptionKind = "centers" | "users";

interface FilterOption {
  id: number;
  name: string;
}

const NO_OPTIONS: FilterOption[] = [];

const filterOptionsQuery = (kind: OptionKind) =>
  queryOptions({
    queryKey: queryKeys.filterOptions(kind),
    queryFn: async ({ signal }) => {
      const fieldsParam = kind === "users" ? "&fields=options" : "";
      const res = await http.get<{ data: FilterOption[] }>(
        `/api/${kind}?all=true&sort=name.asc${fieldsParam}`,
        { signal },
      );
      return res.data.data;
    },
    // Mutations keep these lists up to date via useUpdateFilterOptions, so avoid refetching on
    // every table mount and mode switch.
    staleTime: 5 * 60 * 1000,
    gcTime: Infinity,
  });

/** One list for the table filters. Every filter on screen shares a single request. */
function useOptions(kind: OptionKind, enabled: boolean) {
  const query = useQuery({ ...filterOptionsQuery(kind), enabled });
  return {
    options: query.data ?? NO_OPTIONS,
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
  centers: FilterOption[];
  users: FilterOption[];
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

/** The centers for a form's picker, sharing the filters' request, with a way to retry it. */
export function useCenterOptions() {
  const { data, isError, refetch } = useQuery(filterOptionsQuery("centers"));
  return {
    centers: data ?? NO_OPTIONS,
    status: data ? ("ready" as const) : isError ? ("error" as const) : ("loading" as const),
    retry: () => void refetch(),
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
export function useUpdateFilterOptions(kind: OptionKind): {
  upsert: (record: FilterOption) => void;
  remove: (ids: number[]) => void;
} {
  const queryClient = useQueryClient();
  const queryKey = queryKeys.filterOptions(kind);
  return {
    upsert: ({ id, name }) =>
      queryClient.setQueryData<FilterOption[]>(queryKey, (list) =>
        list ? [...list.filter((o) => o.id !== id), { id, name }].sort(byName) : list,
      ),
    remove: (ids) => {
      const idSet = new Set(ids);
      queryClient.setQueryData<FilterOption[]>(queryKey, (list) =>
        list?.filter((o) => !idSet.has(o.id)),
      );
    },
  };
}
