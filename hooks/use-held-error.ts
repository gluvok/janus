import { useState } from "react";
import type { UseQueryResult } from "@tanstack/react-query";

/**
 * A query's error message, still there while `refetch` retries it. A query with no cached data
 * forgets its error as soon as a retry starts, so the message is held here until it settles.
 */
export function useHeldError<TData>(
  query: UseQueryResult<TData>,
  /** Identifies what the query is for: another query never shows the held message. */
  queryId: string,
  message: string | null,
) {
  const [held, setHeld] = useState<{ queryId: string; message: string } | null>(null);
  const retryingError = held?.queryId === queryId && query.isFetching ? held.message : null;
  const error = message ?? retryingError;

  const refetch = () => {
    const next = error ? { queryId, message: error } : null;
    setHeld(next);
    return query.refetch().finally(() => {
      setHeld((cur) => (cur === next ? null : cur));
    });
  };

  return { error, refetch };
}
