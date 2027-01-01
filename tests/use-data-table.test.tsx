// @vitest-environment jsdom
import { act, waitFor } from "@testing-library/react";
import { AxiosError, type AxiosResponse } from "axios";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { tableActions } from "@/hooks/data-table/table-actions";
import { useDataTable } from "@/hooks/data-table/use-data-table";
import { useDataTableStore } from "@/stores/data-table";
import { toast } from "@/components/ui/toast";
import { apiError } from "./helpers/api-error.ts";
import { resetDataTableStore, TABLE_ID } from "./helpers/data-table.ts";
import { newQueryClient, renderHookWithClient } from "./helpers/query-client.tsx";

vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));

interface Row {
  id: number;
}
type Page = { data: Row[]; totalCount: number };

const goToPage = (pageIndex: number) =>
  act(() => tableActions(TABLE_ID).setPagination((prev) => ({ ...prev, pageIndex })));

beforeEach(resetDataTableStore);
afterEach(() => void vi.useRealTimers());

test("tables showing the same state share one request", async () => {
  const fetchData = vi.fn(async (): Promise<Page> => ({ data: [{ id: 1 }], totalCount: 1 }));
  const options = { tableId: TABLE_ID, columns: [], fetchData };

  const { result } = renderHookWithClient(() => [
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

  const { result } = renderHookWithClient(() =>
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

  renderHookWithClient(() => useDataTable<Row>({ tableId: TABLE_ID, columns: [], fetchData }));

  await waitFor(() => expect(fetchData).toHaveBeenCalledTimes(2));
  expect(fetchData.mock.calls.map(([params]) => params.page)).toEqual([6, 1]);
});

test("a page that exists again is not refused over an out-of-date cached count", async () => {
  const pageIndex = () => useDataTableStore.getState().tables[TABLE_ID]?.pagination.pageIndex;
  let totalCount = 30;
  const fetchData = vi.fn(async (params: Record<string, unknown>): Promise<Page> => ({
    data: params.page === 3 && totalCount > 30 ? [{ id: 31 }] : [],
    totalCount,
  }));
  goToPage(2);
  const { result } = renderHookWithClient(() =>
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
    .mockRejectedValueOnce(apiError({ error: "Too many requests." }))
    .mockResolvedValue({ data: [{ id: 1 }], totalCount: 1 });

  const { result } = renderHookWithClient(() =>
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
    .mockRejectedValueOnce(apiError({ error: "Too many requests." }))
    .mockImplementationOnce(() => new Promise((resolve) => (resolveRetry = resolve)));

  const { result } = renderHookWithClient(() =>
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
    .mockRejectedValueOnce(apiError({ error: "Too many requests." }));

  const { result } = renderHookWithClient(() =>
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

test("a table opened again whose re-check fails keeps its rows and says why once", async () => {
  vi.mocked(toast.add).mockClear();
  const client = newQueryClient();
  const fetchData = vi
    .fn<() => Promise<Page>>()
    .mockResolvedValueOnce({ data: [{ id: 1 }], totalCount: 1 })
    .mockRejectedValueOnce(apiError({ error: "Too many requests." }))
    .mockResolvedValue({ data: [{ id: 2 }], totalCount: 1 });
  const options = { tableId: TABLE_ID, columns: [], fetchData };
  const first = renderHookWithClient(() => useDataTable<Row>(options), client);
  await waitFor(() => expect(first.result.current.data).toEqual([{ id: 1 }]));
  first.unmount();

  const second = renderHookWithClient(() => useDataTable<Row>(options), client);

  await waitFor(() => expect(toast.add).toHaveBeenCalledTimes(1));
  expect(vi.mocked(toast.add).mock.calls[0][0]).toMatchObject({
    type: "error",
    title: "Couldn't Refresh",
    description: "Too many requests.",
  });
  expect(second.result.current).toMatchObject({
    data: [{ id: 1 }],
    error: null,
    isRefreshing: false,
  });
  second.unmount();

  // That failure is still cached, but it was already reported.
  const third = renderHookWithClient(() => useDataTable<Row>(options), client);
  await waitFor(() => expect(third.result.current.data).toEqual([{ id: 2 }]));
  expect(toast.add).toHaveBeenCalledTimes(1);
});

test("going back to a page whose last re-check failed doesn't report it again", async () => {
  vi.mocked(toast.add).mockClear();
  let isFailing = false;
  const fetchData = vi.fn(async (params: Record<string, unknown>): Promise<Page> => {
    if (isFailing) throw apiError({ error: "Too many requests." });
    return { data: [{ id: Number(params.page) }], totalCount: 100 };
  });
  const { result } = renderHookWithClient(() =>
    useDataTable<Row>({ tableId: TABLE_ID, columns: [], fetchData }),
  );
  await waitFor(() => expect(result.current.data).toEqual([{ id: 1 }]));
  isFailing = true;
  act(() => result.current.refresh());
  await waitFor(() => expect(toast.add).toHaveBeenCalledTimes(1));
  isFailing = false;
  goToPage(1);
  await waitFor(() => expect(result.current.data).toEqual([{ id: 2 }]));

  goToPage(0);

  await waitFor(() => expect(fetchData).toHaveBeenCalledTimes(4));
  await waitFor(() => expect(result.current.isRefreshing).toBe(false));
  expect(result.current.data).toEqual([{ id: 1 }]);
  expect(toast.add).toHaveBeenCalledTimes(1);
});

test("every failed refresh is reported, and an error shown in the table is not", async () => {
  vi.mocked(toast.add).mockClear();
  const fetchData = vi
    .fn<() => Promise<Page>>()
    .mockRejectedValueOnce(apiError({ error: "Too many requests." }))
    .mockResolvedValueOnce({ data: [{ id: 1 }], totalCount: 1 })
    .mockRejectedValue(apiError({ error: "Too many requests." }));
  const { result } = renderHookWithClient(() =>
    useDataTable<Row>({ tableId: TABLE_ID, columns: [], fetchData }),
  );
  await waitFor(() => expect(result.current.error).toBe("Too many requests."));
  act(() => result.current.refresh());
  await waitFor(() => expect(result.current.data).toEqual([{ id: 1 }]));
  expect(toast.add).not.toHaveBeenCalled();

  act(() => result.current.refresh());
  await waitFor(() => expect(toast.add).toHaveBeenCalledTimes(1));
  act(() => result.current.refresh());
  await waitFor(() => expect(toast.add).toHaveBeenCalledTimes(2));

  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  expect(toast.add).toHaveBeenCalledTimes(2);
  expect(result.current.data).toEqual([{ id: 1 }]);
});

test("a refresh refused because the session expired is left to the app's own notice", async () => {
  const expired = new AxiosError("Request failed with status code 401");
  expired.response = { status: 401 } as AxiosResponse;
  const fetchData = vi
    .fn()
    .mockResolvedValueOnce({ data: [{ id: 1 }], totalCount: 1 })
    .mockRejectedValueOnce(expired);
  const { result } = renderHookWithClient(() =>
    useDataTable<Row>({ tableId: TABLE_ID, columns: [], fetchData }),
  );
  await waitFor(() => expect(result.current.data).toEqual([{ id: 1 }]));

  act(() => result.current.refresh());

  await waitFor(() => expect(fetchData).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(result.current.isRefreshing).toBe(false));
  expect(toast.add).not.toHaveBeenCalled();
});

/** A fetch that answers only when the test says so. */
function controlledFetch() {
  const pending: ((page: Page) => void)[] = [];
  const fetchData = vi.fn(
    (_params: Record<string, unknown>) => new Promise<Page>((resolve) => pending.push(resolve)),
  );
  const answer = (page: Page) => act(() => pending.shift()?.(page));
  return { fetchData, answer, pending };
}

test("a table opened again dims its last rows while it re-checks them", async () => {
  const client = newQueryClient();
  const { fetchData, answer, pending } = controlledFetch();
  const options = { tableId: TABLE_ID, columns: [], fetchData };
  const first = renderHookWithClient(() => useDataTable<Row>(options), client);
  await waitFor(() => expect(pending).toHaveLength(1));
  answer({ data: [{ id: 1 }], totalCount: 1 });
  await waitFor(() => expect(first.result.current.data).toEqual([{ id: 1 }]));
  first.unmount();

  const second = renderHookWithClient(() => useDataTable<Row>(options), client);

  await waitFor(() => expect(fetchData).toHaveBeenCalledTimes(2));
  expect(second.result.current).toMatchObject({
    data: [{ id: 1 }],
    loading: false,
    isRefreshing: true,
  });
  answer({ data: [{ id: 2 }], totalCount: 1 });
  await waitFor(() => expect(second.result.current.data).toEqual([{ id: 2 }]));
  expect(second.result.current.isRefreshing).toBe(false);
});

test("the last page's rows are dimmed while the next page loads", async () => {
  const { fetchData, answer, pending } = controlledFetch();
  const { result } = renderHookWithClient(() =>
    useDataTable<Row>({ tableId: TABLE_ID, columns: [], fetchData }),
  );
  await waitFor(() => expect(pending).toHaveLength(1));
  answer({ data: [{ id: 1 }], totalCount: 100 });
  await waitFor(() => expect(result.current.data).toEqual([{ id: 1 }]));

  goToPage(1);

  await waitFor(() => expect(result.current.isRefreshing).toBe(true));
  expect(result.current.data).toEqual([{ id: 1 }]);
  answer({ data: [{ id: 2 }], totalCount: 100 });
  await waitFor(() => expect(result.current.isRefreshing).toBe(false));
  expect(result.current.data).toEqual([{ id: 2 }]);
});

test("Refresh dims the rows until the new ones arrive", async () => {
  const { fetchData, answer, pending } = controlledFetch();
  const { result } = renderHookWithClient(() =>
    useDataTable<Row>({ tableId: TABLE_ID, columns: [], fetchData }),
  );
  await waitFor(() => expect(pending).toHaveLength(1));
  answer({ data: [{ id: 1 }], totalCount: 1 });
  await waitFor(() => expect(result.current.data).toEqual([{ id: 1 }]));

  act(() => result.current.refresh());

  await waitFor(() => expect(result.current.isRefreshing).toBe(true));
  answer({ data: [{ id: 2 }], totalCount: 1 });
  await waitFor(() => expect(result.current.isRefreshing).toBe(false));
  expect(result.current.data).toEqual([{ id: 2 }]);
});

test("a cleared filter doesn't call the table empty before the full list arrives", async () => {
  const setCenter = (value: string) =>
    act(() => tableActions(TABLE_ID).setFilter("center_id", value));
  let answer: (page: Page) => void = () => {};
  const fetchData = vi
    .fn()
    .mockResolvedValueOnce({ data: [], totalCount: 0 })
    .mockReturnValueOnce(new Promise<Page>((resolve) => (answer = resolve)));
  setCenter("3");
  const { result } = renderHookWithClient(() =>
    useDataTable<Row>({ tableId: TABLE_ID, columns: [], fetchData }),
  );
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.hasNoRecords).toBe(false);

  setCenter("all");
  await waitFor(() => expect(fetchData).toHaveBeenCalledTimes(2));
  expect(result.current.hasNoRecords).toBe(false);

  await act(async () => answer({ data: [], totalCount: 0 }));
  await waitFor(() => expect(result.current.hasNoRecords).toBe(true));
});

test("a quick range follows the calendar on a page left open, and picked dates stay", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 8, 7, 23, 50) });
  const day = new Date(2026, 8, 7);
  const { setDateRange } = tableActions(TABLE_ID);
  setDateRange({ from: day, to: day }, "Today");
  const fetchData = vi.fn(async (_params: Record<string, unknown>): Promise<Page> => ({
    data: [{ id: 1 }],
    totalCount: 1,
  }));
  const requestedDay = () =>
    new Date(String(fetchData.mock.lastCall?.[0].from)).toLocaleDateString("en-CA");
  const { result } = renderHookWithClient(() =>
    useDataTable<Row>({ tableId: TABLE_ID, columns: [], fetchData }),
  );
  await waitFor(() => expect(result.current.data).toEqual([{ id: 1 }]));
  expect(requestedDay()).toBe("2026-09-07");

  vi.setSystemTime(new Date(2026, 8, 8, 6));
  act(() => result.current.refresh());
  await waitFor(() => expect(requestedDay()).toBe("2026-09-08"));
  expect(result.current.dateRange?.from?.getDate()).toBe(8);

  act(() => setDateRange({ from: day, to: day }));
  await waitFor(() => expect(requestedDay()).toBe("2026-09-07"));
});
