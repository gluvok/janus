import { useEffect, useRef, useState } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { toast } from "@/components/ui/toast";
import { isUnauthorized } from "@/lib/http";
import { getErrorMessage } from "@/lib/utils";

const FALLBACK_ERROR = "An unexpected error occurred.";

/**
 * What the table shows for its query: a spinner before the first rows, dimmed rows while they
 * are replaced, or an error. Retrying never flashes stale rows or a spinner between two errors,
 * and a failed refetch, asked for or automatic, keeps rows that are still right and reports the
 * failure in a toast.
 */
export function useTableFetchState(
  query: UseQueryResult<unknown>,
  /** Identifies the page, search and filters the query is for. */
  paramsKey: string,
) {
  // Rows fetched for exactly these params, as opposed to the previous page's rows held in
  // place while the next page loads.
  const hasCurrentRows = query.data !== undefined && !query.isPlaceholderData;

  // A query with no cached rows forgets its error as soon as a retry starts, so the message is
  // held here until the retry settles.
  const [heldError, setHeldError] = useState<{ paramsKey: string; message: string } | null>(null);
  const retryingError =
    heldError?.paramsKey === paramsKey && query.isFetching ? heldError.message : null;

  const error =
    query.isError && !hasCurrentRows ? getErrorMessage(query.error, FALLBACK_ERROR) : retryingError;
  // No rows to show yet. A later fetch keeps the current rows on screen: see `isRefreshing`.
  const loading = query.isPending && retryingError === null;
  const isRefreshing = query.isFetching && !loading;

  // Failures are counted per query. One that is already there when a page is opened was reported
  // on an earlier visit.
  const { error: queryError, errorUpdateCount: failures } = query;
  const seen = useRef({ paramsKey, failures });
  useEffect(() => {
    const hasNewFailure = seen.current.paramsKey === paramsKey && failures > seen.current.failures;
    seen.current = { paramsKey, failures };
    if (hasNewFailure && hasCurrentRows && !isUnauthorized(queryError)) {
      toast.add({
        type: "error",
        title: "Couldn't Refresh",
        description: getErrorMessage(queryError, FALLBACK_ERROR),
      });
    }
  }, [paramsKey, failures, hasCurrentRows, queryError]);

  const refresh = () => {
    const next = error ? { paramsKey, message: error } : null;
    setHeldError(next);
    void query.refetch().finally(() => {
      setHeldError((cur) => (cur === next ? null : cur));
    });
  };

  return { loading, isRefreshing, error, refresh };
}
