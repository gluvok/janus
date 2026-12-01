import { useEffect, useState } from "react";
import { http } from "@/lib/http";
import { useFilterOptionsStore, type FilterOption } from "@/stores/use-filter-options-store";

type OptionKind = "centers" | "users";

const NO_OPTIONS: FilterOption[] = [];

/** Requests under way, so components mounting together share one fetch. */
const pendingLoads = new Map<OptionKind, Promise<void>>();

function loadOptions(kind: OptionKind): Promise<void> {
  const pending = pendingLoads.get(kind);
  if (pending) return pending;

  const load = http
    .get<{ data: FilterOption[] }>(`/api/${kind}?all=true&sort=name.asc`)
    .then((res) => {
      const options = res.data.data ?? [];
      const cache = useFilterOptionsStore.getState();
      if (kind === "centers") cache.setCenters(options);
      else cache.setUsers(options);
    })
    .finally(() => pendingLoads.delete(kind));
  pendingLoads.set(kind, load);
  return load;
}

/**
 * Center (and optionally user) lists for table filters, read from the shared cache and
 * fetched when missing. `loading` stays true until every requested list has arrived, so a
 * table can hold its filter row back instead of flashing "All centers" over a saved choice.
 */
export function useFilterOptions({ includeUsers }: { includeUsers: boolean }): {
  centers: FilterOption[];
  users: FilterOption[];
  loading: boolean;
} {
  const centers = useFilterOptionsStore((state) => state.centers);
  const users = useFilterOptionsStore((state) => state.users);
  const [failed, setFailed] = useState(false);

  const needsCenters = centers === null;
  const needsUsers = includeUsers && users === null;

  useEffect(() => {
    if (needsCenters) loadOptions("centers").catch(() => setFailed(true));
  }, [needsCenters]);

  useEffect(() => {
    if (needsUsers) loadOptions("users").catch(() => setFailed(true));
  }, [needsUsers]);

  return {
    centers: centers ?? NO_OPTIONS,
    users: users ?? NO_OPTIONS,
    // A failed load is not fatal: the filters show with whatever lists did arrive.
    loading: !failed && (needsCenters || needsUsers),
  };
}
