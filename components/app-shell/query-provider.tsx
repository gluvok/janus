"use client";

import { useEffect, useState } from "react";
import { QueryClient, QueryClientProvider, type Query } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query-keys";
import { useUserStore } from "@/stores/use-user-store";

// A profile read is usually what found the new user, and is still running: dropping it would
// leave the dialog that asked for it loading forever.
const isLastUsersQuery = (query: Query) =>
  query.queryKey[0] !== queryKeys.me[0] || query.state.fetchStatus === "idle";

/** Drops what the last user fetched, and fetches what is on screen again as the new one. */
function dropLastUsersQueries(queryClient: QueryClient) {
  void queryClient.resetQueries({ predicate: isLastUsersQuery });
  queryClient.removeQueries({ type: "inactive", predicate: isLastUsersQuery });
}

export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          // Reads are rate limited per user, and a 401 or 429 fails again on a retry: fetch
          // only when a screen asks, and report the first failure. That includes being offline,
          // where a query would otherwise wait for the network without a word.
          queries: {
            retry: false,
            refetchOnWindowFocus: false,
            refetchOnReconnect: false,
            networkMode: "always",
          },
        },
      }),
  );

  // Cached rows belong to whoever fetched them: drop them when someone else signs in.
  useEffect(() => {
    // Nobody signed in before the first user, so any request already running is theirs.
    let hadUser = useUserStore.getState().user !== null;
    return useUserStore.subscribe((state, previous) => {
      if (!state.user || state.user.id === previous.user?.id) return;
      if (hadUser) dropLastUsersQueries(queryClient);
      hadUser = true;
    });
  }, [queryClient]);

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
