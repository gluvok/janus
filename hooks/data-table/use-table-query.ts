import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query-keys";
import { useKeepPreviousData } from "@/hooks/use-keep-previous-data";
import { useTableFetchState } from "./use-table-fetch-state";

const NO_ROWS: never[] = [];

export type TableFetcher<TData> = (
  params: Record<string, unknown>,
  signal: AbortSignal,
) => Promise<{ data: TData[]; totalCount: number }>;

/** One page of a table's rows for these params, with what to show while it loads or fails. */
export function useTableQuery<TData>({
  tableId,
  fetchData,
  queryParams,
  enabled,
}: {
  tableId: string;
  fetchData: TableFetcher<TData>;
  queryParams: Record<string, unknown>;
  enabled: boolean;
}) {
  // The last page's rows and count stay in place until the next page arrives.
  const keepPreviousData = useKeepPreviousData();

  // The key carries every parameter, so a response is only ever shown for the state that asked
  // for it, and a request nobody is waiting for any more is aborted.
  const query = useQuery({
    queryKey: [...queryKeys.dataTable(tableId), queryParams],
    queryFn: ({ signal }) => fetchData(queryParams, signal),
    enabled,
    ...keepPreviousData,
  });

  const fetchState = useTableFetchState(query, JSON.stringify(queryParams));

  // Only a count that was just fetched for this page says rows were removed; one cached from an
  // earlier visit may be old.
  const isCountFresh = query.isSuccess && !query.isFetching && !query.isPlaceholderData;

  return {
    ...fetchState,
    data: query.data?.data ?? NO_ROWS,
    totalCount: query.data?.totalCount ?? 0,
    /** The rows are still those of the previous parameters. */
    isPrevious: query.isPlaceholderData,
    freshCount: isCountFresh ? query.data.totalCount : undefined,
  };
}
