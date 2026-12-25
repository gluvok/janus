import type { QueryMeta } from "@tanstack/react-query";
import { useUserStore } from "@/stores/use-user-store";

/**
 * Query options that keep the last result on screen while the next one loads, but only one the
 * same user fetched. TanStack's own keepPreviousData can't tell: a page remembers its last
 * result even after QueryProvider has dropped it from the cache for the next user.
 */
export function useKeepPreviousData() {
  const userId = useUserStore((state) => state.user?.id);
  return {
    meta: { userId },
    placeholderData: <T>(previous: T | undefined, query?: { meta?: QueryMeta }) =>
      query?.meta?.userId === userId ? previous : undefined,
  };
}
