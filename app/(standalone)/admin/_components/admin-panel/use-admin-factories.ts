import { useQuery, type QueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query-keys";
import type { AdminFactory } from "@/lib/schemas/onboarding";
import { adminGet } from "./admin-api";

/**
 * Every factory, fetched once per visit: admin routes allow only 5 requests a minute, so
 * the panel keeps the list current by editing the cache after each change instead.
 */
export function useAdminFactories(password: string) {
  return useQuery({
    queryKey: queryKeys.adminFactories,
    queryFn: async ({ signal }) => {
      const res = await adminGet<{ data: AdminFactory[] }>("/factories", password, signal);
      return res.data.data;
    },
    staleTime: Infinity,
  });
}

/** An invalidated list is reloaded on the next visit; editing it would mark it fresh again. */
const isDueForReload = (queryClient: QueryClient) =>
  queryClient.getQueryState(queryKeys.adminFactories)?.isInvalidated === true;

/** Adds a just-created factory to the list, if it was loaded, keeping it sorted by name. */
export function addFactoryToCache(queryClient: QueryClient, factory: AdminFactory): void {
  if (isDueForReload(queryClient)) return;
  queryClient.setQueryData<AdminFactory[]>(queryKeys.adminFactories, (factories) =>
    factories
      ? [...factories, factory].toSorted((a, b) => a.name.localeCompare(b.name))
      : factories,
  );
}

export function addCentersToCache(queryClient: QueryClient, factoryId: number, added: number) {
  if (isDueForReload(queryClient)) return;
  queryClient.setQueryData<AdminFactory[]>(queryKeys.adminFactories, (factories) =>
    factories?.map((factory) =>
      factory.id === factoryId
        ? { ...factory, center_count: factory.center_count + added }
        : factory,
    ),
  );
}
