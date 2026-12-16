import { useQuery } from "@tanstack/react-query";
import { fetch } from "void/client";

import { queryKeys } from "@/lib/query-keys";
import { factoryStore } from "@/stores/use-factory-store";
import { userStore } from "@/stores/use-user-store";

/** Re-reads the signed-in user and factory, and puts them in the stores the app reads. */
export function useMyProfile(enabled = true) {
  return useQuery({
    queryKey: queryKeys.me,
    queryFn: async ({ signal }) => {
      // Reads are rate limited, so a failure is reported, not retried.
      const { data } = await fetch("/api/users/me", { retry: 0, signal });
      // The stores are what the rest of the app reads.
      userStore.getState().setUser(data.user);
      factoryStore.getState().setFactory(data.factory);
      return data;
    },
    enabled,
    // Always the latest profile: nothing else reads this query.
    gcTime: 0,
  });
}
