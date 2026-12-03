import { useQuery } from "@tanstack/react-query";
import { http } from "@/lib/http";
import { queryKeys } from "@/lib/query-keys";
import type { Factory } from "@/lib/schemas/factory";
import type { User } from "@/lib/schemas/users";
import { factoryStore } from "@/stores/use-factory-store";
import { userStore } from "@/stores/use-user-store";

/** Re-reads the signed-in user and factory, and puts them in the stores the app reads. */
export function useMyProfile() {
  return useQuery({
    queryKey: queryKeys.me,
    queryFn: async ({ signal }) => {
      const res = await http.get<{ data: { user: User; factory: Factory } }>("/api/users/me", {
        signal,
      });
      // The stores are what the rest of the app (and this form, through `user`) reads.
      userStore.getState().setUser(res.data.data.user);
      factoryStore.getState().setFactory(res.data.data.factory);
      return res.data.data;
    },
    // Always the latest profile: nothing else reads this query.
    gcTime: 0,
  });
}
