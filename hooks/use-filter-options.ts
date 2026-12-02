import { useEffect } from "react";
import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { http } from "@/lib/http";
import { useFilterOptionsStore, type FilterOption } from "@/stores/use-filter-options-store";

type OptionKind = "centers" | "users";

const NO_OPTIONS: FilterOption[] = [];

const filterOptionsQuery = (kind: OptionKind) =>
  queryOptions({
    queryKey: ["filter-options", kind],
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

/**
 * One list for the table filters. Every filter on screen shares a single request; until it
 * answers, the copy saved in session storage is shown.
 */
function useOptions(kind: OptionKind, enabled: boolean) {
  const saved = useFilterOptionsStore((state) => state[kind]);
  const query = useQuery({ ...filterOptionsQuery(kind), enabled });

  const fetched = query.data;
  useEffect(() => {
    if (!fetched || fetched === saved) return;
    const cache = useFilterOptionsStore.getState();
    if (kind === "centers") cache.setCenters(fetched);
    else cache.setUsers(fetched);
  }, [kind, fetched, saved]);

  return {
    options: fetched ?? saved ?? NO_OPTIONS,
    // A failed load is not fatal: the filters show with whatever lists did arrive.
    loading: enabled && saved === null && query.isPending,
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

/** For screens that rename a center or change the users: has that list fetched again. */
export function useInvalidateFilterOptions(kind: OptionKind): () => void {
  const queryClient = useQueryClient();
  return () => void queryClient.invalidateQueries({ queryKey: filterOptionsQuery(kind).queryKey });
}
