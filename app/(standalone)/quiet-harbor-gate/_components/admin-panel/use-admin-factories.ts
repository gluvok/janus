import { useQuery, type QueryClient } from "@tanstack/react-query";
import { ADMIN_PANEL_PATH } from "@/lib/auth/admin-panel-path";
import { http } from "@/lib/http";
import { queryKeys } from "@/lib/query-keys";
import type { AdminFactory } from "@/lib/schemas/onboarding";

/**
 * Every factory, fetched once per visit: admin routes allow only 5 requests a minute, so
 * the panel keeps the list current by editing the cache after each change instead.
 */
export function useAdminFactories(password: string) {
  return useQuery({
    queryKey: queryKeys.adminFactories,
    queryFn: async ({ signal }) => {
      const res = await http.get<{ data: AdminFactory[] }>(`/api${ADMIN_PANEL_PATH}/factories`, {
        headers: { "x-admin-password": password },
        signal,
      });
      return res.data.data;
    },
    staleTime: Infinity,
  });
}

/** Adds a just-created factory to the list, if it was loaded, keeping it sorted by name. */
export function addFactoryToCache(queryClient: QueryClient, factory: AdminFactory): void {
  queryClient.setQueryData<AdminFactory[]>(queryKeys.adminFactories, (factories) =>
    factories
      ? [...factories, factory].toSorted((a, b) => a.name.localeCompare(b.name))
      : factories,
  );
}

export function addCentersToCache(queryClient: QueryClient, factoryId: number, added: number) {
  queryClient.setQueryData<AdminFactory[]>(queryKeys.adminFactories, (factories) =>
    factories?.map((factory) =>
      factory.id === factoryId
        ? { ...factory, center_count: factory.center_count + added }
        : factory,
    ),
  );
}
