import { useQuery, type QueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query-keys";
import type { FactoryAdmin } from "@/lib/schemas/onboarding";
import { adminGet } from "./admin-api";

/** The picked factory's admins; nothing is fetched for factory 0, meaning none picked. */
export function useFactoryAdmins(factoryId: number, password: string) {
  return useQuery({
    queryKey: queryKeys.factoryAdmins(factoryId),
    queryFn: async ({ signal }) => {
      const res = await adminGet<{ data: FactoryAdmin[] }>(
        `/factories/admins?factory_id=${factoryId}`,
        password,
        signal,
      );
      return res.data.data;
    },
    enabled: factoryId > 0,
    // Admin routes allow only 5 requests a minute, so looking back at a factory costs none.
    staleTime: 60_000,
  });
}

export function removeAdminFromCache(queryClient: QueryClient, factoryId: number, userId: number) {
  queryClient.setQueryData<FactoryAdmin[]>(queryKeys.factoryAdmins(factoryId), (admins) =>
    admins?.filter((admin) => admin.id !== userId),
  );
}
