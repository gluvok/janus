// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { useDataTable } from "@/hooks/data-table/use-data-table";
import { useDataTableStore } from "@/stores/data-table";
import { toast } from "@/components/ui/toast";

vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));

interface Row {
  id: number;
}
type Page = { data: Row[]; total_count: number };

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
  act(() =>
    useDataTableStore.getState().setTablePagination(TABLE_ID, (prev) => ({ ...prev, pageIndex })),
  );

// Without this a table left mounted by one test reacts to the next test's page changes.
afterEach(cleanup);

beforeEach(() => {
  localStorage.clear();
  useDataTableStore.setState({ tables: {} });
});

test("tables showing the same state share one request", async () => {
  const fetchData = vi.fn(async (): Promise<Page> => ({ data: [{ id: 1 }], total_count: 1 }));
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
    expect.objectContaining({ page: "1", sort: expect.any(String) }),
    expect.any(AbortSignal),
  ]);
});

test("a request for a page the user has left is aborted and never shown", async () => {
  const requests: { signal: AbortSignal; resolve: (page: Page) => void }[] = [];
  const fetchData = (_params: Record<string, string>, signal: AbortSignal) =>
    new Promise<Page>((resolve) => requests.push({ signal, resolve }));

  const { result } = renderWithClient(() =>
    useDataTable<Row>({ tableId: TABLE_ID, columns: [], fetchData }),
  );
  await waitFor(() => expect(requests).toHaveLength(1));

  goToPage(1);
  await waitFor(() => expect(requests).toHaveLength(2));
  expect(requests[0].signal.aborted).toBe(true);

  requests[1].resolve({ data: [{ id: 2 }], total_count: 1000 });
  await waitFor(() => expect(result.current.data).toEqual([{ id: 2 }]));
  expect(result.current.loading).toBe(false);

  // The first page answering late changes nothing.
  await act(async () => {
    requests[0].resolve({ data: [{ id: 1 }], total_count: 1000 });
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(result.current.data).toEqual([{ id: 2 }]);
});

test("a page past the last one steps back to the last page", async () => {
  goToPage(5);
  const fetchData = vi.fn(async (_params: Record<string, string>): Promise<Page> => ({
    data: [{ id: 1 }],
    total_count: 3,
  }));

  renderWithClient(() => useDataTable<Row>({ tableId: TABLE_ID, columns: [], fetchData }));

  await waitFor(() => expect(fetchData).toHaveBeenCalledTimes(2));
  expect(fetchData.mock.calls.map(([params]) => params.page)).toEqual(["6", "1"]);
});

test("a page that exists again is not refused over an out-of-date cached count", async () => {
  const pageIndex = () => useDataTableStore.getState().tables[TABLE_ID]?.pagination.pageIndex;
  let total_count = 30;
  const fetchData = vi.fn(async (params: Record<string, string>): Promise<Page> => ({
    data: params.page === "3" && total_count > 30 ? [{ id: 31 }] : [],
    total_count,
  }));
  goToPage(2);
  const { result } = renderWithClient(() =>
    useDataTable<Row>({ tableId: TABLE_ID, columns: [], fetchData }),
  );
  // Page 3 of 30 rows is past the end, so the table steps back and caches that count.
  await waitFor(() => expect(pageIndex()).toBe(1));
  await waitFor(() => expect(result.current.loading).toBe(false));

  total_count = 31;
  goToPage(2);

  await waitFor(() => expect(result.current.data).toEqual([{ id: 31 }]));
  expect(pageIndex()).toBe(2);
});

test("a failed request is reported and refresh asks again", async () => {
  const fetchData = vi
    .fn<() => Promise<Page>>()
    .mockRejectedValueOnce(new Error("Too many requests."))
    .mockResolvedValue({ data: [{ id: 1 }], total_count: 1 });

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

  act(() => resolveRetry({ data: [{ id: 1 }], total_count: 1 }));
  await waitFor(() => expect(result.current.error).toBeNull());
  expect(result.current.data).toEqual([{ id: 1 }]);
});

test("a failed refresh keeps the rows on screen and says why in a toast", async () => {
  vi.mocked(toast.add).mockClear();
  const fetchData = vi
    .fn<() => Promise<Page>>()
    .mockResolvedValueOnce({ data: [{ id: 1 }], total_count: 1 })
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

/** A fetch that answers only when the test says so. */
function controlledFetch() {
  const pending: ((page: Page) => void)[] = [];
  const fetchData = vi.fn(
    (_params: Record<string, string>) => new Promise<Page>((resolve) => pending.push(resolve)),
  );
  const answer = (page: Page) => act(() => pending.shift()?.(page));
  return { fetchData, answer, pending };
}

test("a table opened again dims its last rows while it re-checks them", async () => {
  const client = newClient();
  const { fetchData, answer, pending } = controlledFetch();
  const options = { tableId: TABLE_ID, columns: [], fetchData };
  const first = renderWithClient(() => useDataTable<Row>(options), client);
  await waitFor(() => expect(pending).toHaveLength(1));
  answer({ data: [{ id: 1 }], total_count: 1 });
  await waitFor(() => expect(first.result.current.data).toEqual([{ id: 1 }]));
  first.unmount();

  const second = renderWithClient(() => useDataTable<Row>(options), client);

  await waitFor(() => expect(fetchData).toHaveBeenCalledTimes(2));
  expect(second.result.current).toMatchObject({
    data: [{ id: 1 }],
    loading: false,
    isRefreshing: true,
  });
  answer({ data: [{ id: 2 }], total_count: 1 });
  await waitFor(() => expect(second.result.current.data).toEqual([{ id: 2 }]));
  expect(second.result.current.isRefreshing).toBe(false);
});

test("the last page's rows are dimmed while the next page loads", async () => {
  const { fetchData, answer, pending } = controlledFetch();
  const { result } = renderWithClient(() =>
    useDataTable<Row>({ tableId: TABLE_ID, columns: [], fetchData }),
  );
  await waitFor(() => expect(pending).toHaveLength(1));
  answer({ data: [{ id: 1 }], total_count: 100 });
  await waitFor(() => expect(result.current.data).toEqual([{ id: 1 }]));

  goToPage(1);

  await waitFor(() => expect(result.current.isRefreshing).toBe(true));
  expect(result.current.data).toEqual([{ id: 1 }]);
  answer({ data: [{ id: 2 }], total_count: 100 });
  await waitFor(() => expect(result.current.isRefreshing).toBe(false));
  expect(result.current.data).toEqual([{ id: 2 }]);
});

test("Refresh dims the rows until the new ones arrive", async () => {
  const { fetchData, answer, pending } = controlledFetch();
  const { result } = renderWithClient(() =>
    useDataTable<Row>({ tableId: TABLE_ID, columns: [], fetchData }),
  );
  await waitFor(() => expect(pending).toHaveLength(1));
  answer({ data: [{ id: 1 }], total_count: 1 });
  await waitFor(() => expect(result.current.data).toEqual([{ id: 1 }]));

  act(() => result.current.refresh());

  await waitFor(() => expect(result.current.isRefreshing).toBe(true));
  answer({ data: [{ id: 2 }], total_count: 1 });
  await waitFor(() => expect(result.current.isRefreshing).toBe(false));
  expect(result.current.data).toEqual([{ id: 2 }]);
});

test("search is debounced 300 ms and resets to page 0", async () => {
  const pageIndex = () => useDataTableStore.getState().tables[TABLE_ID]?.pagination.pageIndex;
  const fetchData = vi.fn(async (_params: Record<string, string>): Promise<Page> => ({
    data: [{ id: 1 }],
    total_count: 100,
  }));
  goToPage(3);
  renderWithClient(() => useDataTable<Row>({ tableId: TABLE_ID, columns: [], fetchData }));
  await waitFor(() => expect(fetchData).toHaveBeenCalledTimes(1));

  const typedAt = Date.now();
  act(() => useDataTableStore.getState().setTableSearch(TABLE_ID, "MH12"));

  // The page resets at once, but nothing is fetched for the search until typing pauses.
  expect(pageIndex()).toBe(0);
  await new Promise((resolve) => setTimeout(resolve, 150));
  expect(fetchData.mock.calls.some(([params]) => "search" in params)).toBe(false);

  await waitFor(() =>
    expect(fetchData.mock.calls.some(([params]) => params.search === "MH12")).toBe(true),
  );
  expect(Date.now() - typedAt).toBeGreaterThanOrEqual(290);
  // One request for the new search, none for the old page with the new search.
  expect(fetchData.mock.calls.filter(([params]) => params.search === "MH12")).toEqual([
    [expect.objectContaining({ page: "1", search: "MH12" }), expect.any(AbortSignal)],
  ]);
});

test("the page is clamped when total_count shrinks", async () => {
  const pageIndex = () => useDataTableStore.getState().tables[TABLE_ID]?.pagination.pageIndex;
  let total_count = 100;
  const fetchData = vi.fn(async (_params: Record<string, string>): Promise<Page> => ({
    data: [{ id: 1 }],
    total_count,
  }));
  goToPage(4);
  const { result } = renderWithClient(() =>
    useDataTable<Row>({ tableId: TABLE_ID, columns: [], fetchData }),
  );
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(pageIndex()).toBe(4);

  total_count = 20;
  act(() => result.current.refresh());

  // 20 rows at 15 a page is two pages, so page index 4 steps back to 1.
  await waitFor(() => expect(pageIndex()).toBe(1));
});

test("every query value is a string", async () => {
  const fetchData = vi.fn(async (_params: Record<string, string>): Promise<Page> => ({
    data: [],
    total_count: 0,
  }));
  useDataTableStore.getState().setTableFilter(TABLE_ID, "center_id", "3");
  renderWithClient(() => useDataTable<Row>({ tableId: TABLE_ID, columns: [], fetchData }));

  await waitFor(() => expect(fetchData).toHaveBeenCalled());

  const params = fetchData.mock.calls[0][0];
  expect(params).toMatchObject({ page: "1", center_id: "3" });
  expect(Object.values(params).every((value) => typeof value === "string")).toBe(true);
});
