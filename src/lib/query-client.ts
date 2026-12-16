import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";

import { toast } from "@/components/ui/toast";

const UNAUTHORIZED = 401;
const LOGIN_PATH = "/login";

/** True for a FetchError (or anything shaped like one) whose response was 401. */
function isUnauthorized(error: unknown): boolean {
  return error instanceof Error && "status" in error && error.status === UNAUTHORIZED;
}

/** An expired or revoked session: say so and go to login, keeping where the user was. */
function sendToLogin(): void {
  const { pathname, search } = window.location;
  if (pathname.startsWith(LOGIN_PATH)) return;

  toast.add({
    type: "error",
    title: "Session Expired",
    description: "Your session has expired. Please log in again.",
  });

  const target = `${pathname}${search}`;
  // A full load, so the guard middleware decides what the user sees next.
  window.location.assign(
    LOGIN_PATH + (target === "/" ? "" : `?next=${encodeURIComponent(target)}`),
  );
}

function onError(error: unknown): void {
  if (isUnauthorized(error)) sendToLogin();
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      // Reads are rate limited per user, and a 401 or 429 fails again on a retry: fetch only
      // when a screen asks, and report the first failure.
      queries: { retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false },
    },
  });
}
