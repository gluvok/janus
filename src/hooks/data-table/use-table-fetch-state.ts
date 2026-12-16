import { useState } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { toast } from "@/components/ui/toast";
import { getErrorMessage } from "@/lib/utils";

const FALLBACK_ERROR = "An unexpected error occurred.";

/**
 * What the table shows for its query: a spinner before the first rows, dimmed rows while they
 * are replaced, or an error. Retrying never flashes stale rows or a spinner between two errors,
 * and a failed refresh keeps rows that are still right and reports the failure in a toast.
 */
export function useTableFetchState<TResult>(
  query: UseQueryResult<TResult>,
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

  const refresh = () => {
    setHeldError(error ? { paramsKey, message: error } : null);
    void query.refetch().then((result) => {
      setHeldError(null);
      if (result.isError && hasCurrentRows) {
        toast.add({
          type: "error",
          title: "Couldn't refresh",
          description: getErrorMessage(result.error, FALLBACK_ERROR),
        });
      }
    });
  };

  return { loading, isRefreshing, error, refresh };
}
