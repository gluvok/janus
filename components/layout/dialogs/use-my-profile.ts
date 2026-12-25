import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query-keys";
import { fetchSession } from "@/stores/session";

/**
 * Re-reads the signed-in user and factory while a dialog is open, and puts them in the stores
 * the app reads. `data` is set only once a fresh, successful read is in.
 */
export function useMyProfile(dialog: "account" | "settings", open: boolean) {
  const query = useQuery({
    queryKey: queryKeys.myProfile(dialog),
    queryFn: ({ signal }) => fetchSession(signal),
    enabled: open,
    // Always the latest profile: nothing else reads this query.
    gcTime: 0,
  });
  const isLoading = query.isPending || query.isFetching;
  return { query, isLoading, data: !isLoading && !query.isError ? query.data : undefined };
}
