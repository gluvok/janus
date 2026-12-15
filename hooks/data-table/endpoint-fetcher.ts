import { http } from "@/lib/http";

/** A `fetchData` for `useDataTable` that GETs one table endpoint with the query params. */
export function endpointFetcher<TData>(endpoint: string) {
  return async (
    params: Record<string, unknown>,
    signal: AbortSignal,
  ): Promise<{ data: TData[]; totalCount: number }> => {
    const res = await http.get<{ data: TData[]; total_count: number }>(endpoint, {
      params,
      signal,
    });
    return { data: res.data.data, totalCount: res.data.total_count };
  };
}
