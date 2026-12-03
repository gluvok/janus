import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { http } from "@/lib/http";
import { queryKeys } from "@/lib/query-keys";

type OptionKind = "centers" | "users";

export interface FilterOption {
  id: number;
  name: string;
}

const NO_OPTIONS: FilterOption[] = [];

const filterOptionsQuery = (kind: OptionKind) =>
  queryOptions({
    queryKey: queryKeys.filterOptions(kind),
    queryFn: async ({ signal }) => {
      const res = await http.get<{ data: FilterOption[] }>(`/api/${kind}?all=true&sort=name.asc`, {
        signal,
      });
      return res.data.data;
    },
    // Fetched once per page load and kept for all of it, even while no filter is on screen.
    staleTime: Infinity,
    gcTime: Infinity,
  });

/** One list for the table filters. Every filter on screen shares a single request. */
function useOptions(kind: OptionKind, enabled: boolean) {
  const query = useQuery({ ...filterOptionsQuery(kind), enabled });
  return {
    options: query.data ?? NO_OPTIONS,
    // A failed load is not fatal: the filters show with whatever lists did arrive.
    loading: enabled && query.isPending,
  };
}

/**
 * Center (and optionally user) lists for table filters. `loading` stays true until every
 * requested list has arrived, so a table can hold its filter row back instead of flashing
 * "All centers" over a saved choice.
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

const byName = (a: FilterOption, b: FilterOption) => a.name.localeCompare(b.name);

/**
 * For screens that rename a center or change the users: patches the cached list from the
 * saved record instead of fetching it again. A list that isn't cached yet is left alone; it is
 * fetched fresh when a table first needs it.
 */
export function useUpdateFilterOptions(kind: OptionKind): {
  upsert: (record: FilterOption) => void;
  remove: (ids: number[]) => void;
} {
  const queryClient = useQueryClient();
  const { queryKey } = filterOptionsQuery(kind);
  return {
    upsert: ({ id, name }) =>
      queryClient.setQueryData(queryKey, (list) =>
        list ? [...list.filter((o) => o.id !== id), { id, name }].sort(byName) : list,
      ),
    remove: (ids) =>
      queryClient.setQueryData(queryKey, (list) => list?.filter((o) => !ids.includes(o.id))),
  };
}
