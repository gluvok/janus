"use client";

import { useEffect, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useUserStore } from "@/stores/use-user-store";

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

  // Cached rows belong to whoever fetched them: drop them when someone else signs in.
  useEffect(
    () =>
      useUserStore.subscribe((state, previous) => {
        if (state.user && state.user.id !== previous.user?.id) queryClient.clear();
      }),
    [queryClient],
  );

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
