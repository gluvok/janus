import "server-only";
import {
  defaultShouldDehydrateQuery,
  dehydrate,
  HydrationBoundary,
  QueryClient,
} from "@tanstack/react-query";
import { getServerSession } from "@/lib/auth";
import { fetchTablePage } from "@/lib/api/query/table-page";
import { readMode, type EntityMode } from "@/lib/mode";
import { queryKeys } from "@/lib/query-keys";
import { readTableQueryState, toTableApiParams } from "@/lib/table/url-state";

type PageSearchParams = Record<string, string | string[] | undefined>;

function toUrlSearchParams(params: PageSearchParams): URLSearchParams {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    for (const item of [value ?? []].flat()) search.append(key, item);
  }
  return search;
}

/**
 * Starts the table's first read on the server, from the page URL, and streams it into the
 * browser's query cache, so the table doesn't wait for hydration to ask for its rows. The key
 * and params are the ones useDataTable builds from the same URL.
 */
export async function TablePrefetch({
  searchParams,
  tableId,
  children,
}: {
  searchParams: Promise<PageSearchParams>;
  /** The table on this page, given the page's automatic/manual mode. */
  tableId: (mode: EntityMode) => string;
  children: React.ReactNode;
}) {
  const [params, session] = await Promise.all([searchParams, getServerSession()]);
  const queryClient = new QueryClient();

  if (session) {
    const url = toUrlSearchParams(params);
    const id = tableId(readMode(url));
    const apiParams = toTableApiParams(readTableQueryState(url, id));
    // Not awaited: the pending query is dehydrated and resolves in the browser.
    void queryClient.prefetchQuery({
      queryKey: [...queryKeys.dataTable(id), apiParams],
      // Tagged so useDataTable treats these rows as fresh on mount instead of fetching them
      // again; the browser's next fetch replaces the data, tag and all.
      queryFn: async () => ({
        ...(await fetchTablePage(id, apiParams, session.factory.id)),
        prefetched: true,
      }),
    });
  }

  return (
    <HydrationBoundary
      state={dehydrate(queryClient, {
        shouldDehydrateQuery: (query) =>
          defaultShouldDehydrateQuery(query) || query.state.status === "pending",
      })}
    >
      {children}
    </HydrationBoundary>
  );
}
