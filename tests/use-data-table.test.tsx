// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider, dehydrate, hydrate } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { useDataTable } from "@/hooks/data-table/use-data-table";
import { tableActions } from "@/hooks/data-table/table-actions";
import { queryKeys } from "@/lib/query-keys";
import { readTableQueryState, toTableApiParams } from "@/lib/table/url-state";
import { useDataTableStore } from "@/stores/data-table";
import { toast } from "@/components/ui/toast";

vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
// Like Next's router, useSearchParams follows history.replaceState.
vi.mock("next/navigation", async () => {
  const { useSyncExternalStore } = await import("react");
  const listeners = new Set<() => void>();
  const replaceState = window.history.replaceState.bind(window.history);
  window.history.replaceState = (...args: Parameters<History["replaceState"]>) => {
    replaceState(...args);
    listeners.forEach((listener) => listener());
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  return {
    useSearchParams: () =>
      new URLSearchParams(useSyncExternalStore(subscribe, () => window.location.search)),
  };
});

interface Row {
  id: number;
}
type Page = { data: Row[]; totalCount: number };

const TABLE_ID = "test_table";

const newClient = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });

function renderWithClient<T>(hook: () => T, client = newClient()) {
  return renderHook(hook, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
}

const goToPage = (pageIndex: number) =>
  act(() => tableActions(TABLE_ID).setPagination((prev) => ({ ...prev, pageIndex })));
const urlState = () => readTableQueryState(new URLSearchParams(window.location.search), TABLE_ID);

// Without this a table left mounted by one test reacts to the next test's page changes.
afterEach(cleanup);

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, "", "/");
  useDataTableStore.setState({ tables: {} });
});

test("tables showing the same state share one request", async () => {
  const fetchData = vi.fn(async (): Promise<Page> => ({ data: [{ id: 1 }], totalCount: 1 }));
  const options = { tableId: TABLE_ID, columns: [], fetchData };

  const { result } = renderWithClient(() => [
    useDataTable<Row>(options),
    useDataTable<Row>(options),
  ]);
  expect(result.current[0].loading).toBe(true);

  await waitFor(() => expect(result.current[1].data).toEqual([{ id: 1 }]));
  expect(result.current[0].loading).toBe(false);
  expect(fetchData).toHaveBeenCalledTimes(1);
  expect(fetchData.mock.calls[0]).toEqual([
    expect.objectContaining({ page: 1, sort: expect.any(String) }),
    expect.any(AbortSignal),
  ]);
});

test("a request for a page the user has left is aborted and never shown", async () => {
  const requests: { signal: AbortSignal; resolve: (page: Page) => void }[] = [];
  const fetchData = (_params: Record<string, unknown>, signal: AbortSignal) =>
    new Promise<Page>((resolve) => requests.push({ signal, resolve }));

  const { result } = renderWithClient(() =>
    useDataTable<Row>({ tableId: TABLE_ID, columns: [], fetchData }),
  );
  await waitFor(() => expect(requests).toHaveLength(1));

  goToPage(1);
  await waitFor(() => expect(requests).toHaveLength(2));
  expect(requests[0].signal.aborted).toBe(true);

  requests[1].resolve({ data: [{ id: 2 }], totalCount: 1000 });
  await waitFor(() => expect(result.current.data).toEqual([{ id: 2 }]));
  expect(result.current.loading).toBe(false);

  // The first page answering late changes nothing.
  await act(async () => {
    requests[0].resolve({ data: [{ id: 1 }], totalCount: 1000 });
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(result.current.data).toEqual([{ id: 2 }]);
});

test("a page past the last one steps back to the last page", async () => {
  goToPage(5);
  const fetchData = vi.fn(async (_params: Record<string, unknown>): Promise<Page> => ({
    data: [{ id: 1 }],
    totalCount: 3,
  }));

  renderWithClient(() => useDataTable<Row>({ tableId: TABLE_ID, columns: [], fetchData }));

  await waitFor(() => expect(fetchData).toHaveBeenCalledTimes(2));
  expect(fetchData.mock.calls.map(([params]) => params.page)).toEqual([6, 1]);
});

test("a page that exists again is not refused over an out-of-date cached count", async () => {
  const pageIndex = () => urlState().pagination.pageIndex;
  let totalCount = 30;
  const fetchData = vi.fn(async (params: Record<string, unknown>): Promise<Page> => ({
    data: params.page === 3 && totalCount > 30 ? [{ id: 31 }] : [],
    totalCount,
  }));
  goToPage(2);
  const { result } = renderWithClient(() =>
    useDataTable<Row>({ tableId: TABLE_ID, columns: [], fetchData }),
  );
  // Page 3 of 30 rows is past the end, so the table steps back and caches that count.
  await waitFor(() => expect(pageIndex()).toBe(1));
  await waitFor(() => expect(result.current.loading).toBe(false));

  totalCount = 31;
  goToPage(2);

  await waitFor(() => expect(result.current.data).toEqual([{ id: 31 }]));
  expect(pageIndex()).toBe(2);
});

test("a failed request is reported and refresh asks again", async () => {
  const fetchData = vi
    .fn<() => Promise<Page>>()
    .mockRejectedValueOnce(new Error("Too many requests."))
    .mockResolvedValue({ data: [{ id: 1 }], totalCount: 1 });

  const { result } = renderWithClient(() =>
    useDataTable<Row>({ tableId: TABLE_ID, columns: [], fetchData }),
  );
  await waitFor(() => expect(result.current.error).toBe("Too many requests."));
  expect(result.current.loading).toBe(false);

  act(() => result.current.refresh());

  await waitFor(() => expect(result.current.data).toEqual([{ id: 1 }]));
  expect(result.current.error).toBeNull();
});

test("the error stays on screen while a retry is running", async () => {
  let resolveRetry: (page: Page) => void = () => {};
  const fetchData = vi
    .fn<() => Promise<Page>>()
    .mockRejectedValueOnce(new Error("Too many requests."))
    .mockImplementationOnce(() => new Promise((resolve) => (resolveRetry = resolve)));

  const { result } = renderWithClient(() =>
    useDataTable<Row>({ tableId: TABLE_ID, columns: [], fetchData }),
  );
  await waitFor(() => expect(result.current.error).toBe("Too many requests."));

  act(() => result.current.refresh());
  await waitFor(() => expect(result.current.isRefreshing).toBe(true));
  expect(result.current.error).toBe("Too many requests.");

  act(() => resolveRetry({ data: [{ id: 1 }], totalCount: 1 }));
  await waitFor(() => expect(result.current.error).toBeNull());
  expect(result.current.data).toEqual([{ id: 1 }]);
});

test("a failed refresh keeps the rows on screen and says why in a toast", async () => {
  vi.mocked(toast.add).mockClear();
  const fetchData = vi
    .fn<() => Promise<Page>>()
    .mockResolvedValueOnce({ data: [{ id: 1 }], totalCount: 1 })
    .mockRejectedValueOnce(new Error("Too many requests."));

  const { result } = renderWithClient(() =>
    useDataTable<Row>({ tableId: TABLE_ID, columns: [], fetchData }),
  );
  await waitFor(() => expect(result.current.data).toEqual([{ id: 1 }]));

  act(() => result.current.refresh());
  await waitFor(() => expect(toast.add).toHaveBeenCalledTimes(1));
  expect(vi.mocked(toast.add).mock.calls[0][0]).toMatchObject({
    type: "error",
    description: "Too many requests.",
  });
  expect(result.current.error).toBeNull();
  expect(result.current.isRefreshing).toBe(false);
  expect(result.current.data).toEqual([{ id: 1 }]);
});

test("typing shows in the search box at once and reaches the URL when typing pauses", async () => {
  goToPage(3);
  const fetchData = vi.fn(async (_params: Record<string, unknown>): Promise<Page> => ({
    data: [],
    totalCount: 100,
  }));
  const { result } = renderWithClient(() =>
    useDataTable<Row>({ tableId: TABLE_ID, columns: [], fetchData }),
  );

  act(() => result.current.setSearch("MH"));
  act(() => result.current.setSearch("MH12"));
  expect(result.current.search).toBe("MH12");
  expect(urlState().search).toBe("");

  // One write for the pause, and a new search starts from the first page.
  await waitFor(() => expect(urlState().search).toBe("MH12"));
  expect(urlState().pagination.pageIndex).toBe(0);
  await waitFor(() =>
    expect(fetchData).toHaveBeenLastCalledWith(
      expect.objectContaining({ search: "MH12", page: 1 }),
      expect.any(AbortSignal),
    ),
  );
  expect(fetchData.mock.calls.some(([params]) => params.search === "MH")).toBe(false);

  // Resetting clears the box and the URL together.
  act(() => result.current.resetAllFilters());
  expect(result.current.search).toBe("");
  expect(urlState().search).toBe("");
});

test("rows the server prefetched for this page load are not fetched again on mount", async () => {
  // What TablePrefetch does on the server, for the same URL.
  const server = new QueryClient();
  const params = toTableApiParams(readTableQueryState(new URLSearchParams(), TABLE_ID));
  await server.prefetchQuery({
    queryKey: [...queryKeys.dataTable(TABLE_ID), params],
    queryFn: async () => ({ data: [{ id: 9 }], totalCount: 1, prefetched: true }),
  });
  const client = newClient();
  hydrate(client, dehydrate(server));

  const fetchData = vi.fn(async (): Promise<Page> => ({ data: [{ id: 1 }], totalCount: 1 }));
  const { result } = renderWithClient(
    () => useDataTable<Row>({ tableId: TABLE_ID, columns: [], fetchData }),
    client,
  );

  expect(result.current.data).toEqual([{ id: 9 }]);
  await act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
  expect(fetchData).not.toHaveBeenCalled();

  // Refresh still asks the server.
  act(() => result.current.refresh());
  await waitFor(() => expect(result.current.data).toEqual([{ id: 1 }]));
});
