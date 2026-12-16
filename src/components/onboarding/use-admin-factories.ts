import { type QueryClient, useQuery } from "@tanstack/react-query";
import { fetch } from "void/client";

import { queryKeys } from "@/lib/query-keys";
import type { AdminFactory } from "@/schemas/onboarding";

import { ADMIN_PANEL_PATH } from "./admin-panel-path";

/**
 * Every factory, fetched once per visit: admin routes allow only 5 requests a minute, so
 * the panel keeps the list current by editing the cache after each change instead.
 */
export function useAdminFactories(password: string) {
  return useQuery({
    queryKey: queryKeys.adminFactories,
    queryFn: async ({ signal }) => {
      // The route's wrapper can answer a raw Response, so typed fetch infers `never` here.
      const res: { data: AdminFactory[] } = await fetch(`/api${ADMIN_PANEL_PATH}/factories`, {
        headers: { "x-admin-password": password },
        signal,
        retry: 0,
      });
      return res.data;
    },
    staleTime: Infinity,
  });
}

/** Adds a just-created factory to the list, if it was loaded, keeping it sorted by name. */
export function addFactoryToCache(queryClient: QueryClient, factory: AdminFactory): void {
  queryClient.setQueryData<AdminFactory[]>(queryKeys.adminFactories, (factories) =>
    factories ? [...factories, factory].sort((a, b) => a.name.localeCompare(b.name)) : factories,
  );
}

export function addCentersToCache(
  queryClient: QueryClient,
  factoryId: number,
  added: number,
): void {
  queryClient.setQueryData<AdminFactory[]>(queryKeys.adminFactories, (factories) =>
    factories?.map((factory) =>
      factory.id === factoryId
        ? { ...factory, center_count: factory.center_count + added }
        : factory,
    ),
  );
}
