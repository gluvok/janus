import { useEffect } from "react";
import { http } from "@/lib/http";
import { useFilterOptionsStore, type FilterOption } from "@/stores/use-filter-options-store";

type OptionKind = "centers" | "users";

const NO_OPTIONS: FilterOption[] = [];

/** Requests under way, so components mounting together share one fetch. */
const pendingLoads = new Map<OptionKind, Promise<void>>();

/** Lists already fetched since this page loaded; a list restored from session storage is not. */
const freshKinds = new Set<OptionKind>();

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
      freshKinds.add(kind);
    })
    .finally(() => pendingLoads.delete(kind));
  pendingLoads.set(kind, load);
  return load;
}

/** Lists whose fetch failed; the filters then show without them instead of waiting forever. */
const failedKinds = new Set<OptionKind>();

/** One shared promise per set of missing lists, so `use` reads the same one on every render. */
const pendingSets = new Map<string, Promise<void>>();

function loadMissing(kinds: OptionKind[]): Promise<void> {
  const key = kinds.join("+");
  let pending = pendingSets.get(key);
  if (!pending) {
    pending = Promise.all(
      kinds.map((kind) =>
        loadOptions(kind).catch(() => {
          failedKinds.add(kind);
        }),
      ),
    ).then(() => {
      pendingSets.delete(key);
    });
    pendingSets.set(key, pending);
  }
  return pending;
}

/**
 * Center (and optionally user) lists for table filters, read from the shared cache and
 * fetched when missing. `pending` is set until every requested list has arrived; the toolbar
 * reads it with `use` so its filter row waits in a Suspense fallback instead of flashing
 * "All centers" over a saved choice. A list restored from session storage shows at once and
 * is refreshed quietly, once per page load.
 */
export function useFilterOptions({ includeUsers }: { includeUsers: boolean }): {
  centers: FilterOption[];
  users: FilterOption[];
  pending: Promise<void> | null;
} {
  const centers = useFilterOptionsStore((state) => state.centers);
  const users = useFilterOptionsStore((state) => state.users);

  const missing: OptionKind[] = [];
  if (centers === null && !failedKinds.has("centers")) missing.push("centers");
  if (includeUsers && users === null && !failedKinds.has("users")) missing.push("users");

  useEffect(() => {
    if (centers !== null && !freshKinds.has("centers")) loadOptions("centers").catch(() => {});
  }, [centers]);

  useEffect(() => {
    if (includeUsers && users !== null && !freshKinds.has("users")) {
      loadOptions("users").catch(() => {});
    }
  }, [users, includeUsers]);

  return {
    centers: centers ?? NO_OPTIONS,
    users: users ?? NO_OPTIONS,
    pending: missing.length > 0 ? loadMissing(missing) : null,
  };
}
