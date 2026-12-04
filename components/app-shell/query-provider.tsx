"use client";

import { useEffect, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { userStore } from "@/stores/use-user-store";

export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          // Reads are rate limited per user, and a 401 or 429 fails again on a retry: fetch
          // only when a screen asks, and report the first failure.
          queries: { retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false },
        },
      }),
  );

  // Cached rows belong to whoever fetched them: drop them when the user changes (signed out, or
  // someone else signed in). Filling the store on page load isn't a change: it would discard the
  // rows the server just streamed in.
  useEffect(
    () =>
      userStore.subscribe((state, previous) => {
        if (previous.isInitialized && state.user?.id !== previous.user?.id) queryClient.clear();
      }),
    [queryClient],
  );

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
