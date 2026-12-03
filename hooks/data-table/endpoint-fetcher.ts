import { http } from "@/lib/http";

/** A `fetchData` for `useDataTable` that GETs one table endpoint with the query params. */
export function endpointFetcher<TData>(endpoint: string) {
  return async (
    params: Record<string, unknown>,
    signal: AbortSignal,
  ): Promise<{ data: TData[]; totalCount: number }> => {
    const res = await http.get<{ data: TData[]; totalCount: number }>(endpoint, {
      params,
      signal,
    });
    return res.data;
  };
}
