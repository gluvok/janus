// @vitest-environment jsdom
import { Activity, type ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { onlineManager, useQueryClient } from "@tanstack/react-query";
import { beforeEach, expect, test, vi } from "vitest";
import { QueryProvider } from "@/components/app-shell/query-provider";
import { useMyProfile } from "@/components/layout/dialogs/use-my-profile";
import { useDashboardStats } from "@/app/(dashboard)/_components/dashboard/use-dashboard-stats";
import { useTableQuery } from "@/hooks/data-table/use-table-query";
import { http, UserFacingError } from "@/lib/http";
import { queryKeys } from "@/lib/query-keys";
import type { User } from "@/lib/schemas/users";
import { useUserStore } from "@/stores/use-user-store";
import { TABLE_ID } from "./helpers/data-table.ts";

vi.mock("@/lib/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/http")>()),
  http: { get: vi.fn() },
}));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));

const userWithId = (id: number): User => ({
  id,
  username: `user${id}`,
  name: `User ${id}`,
  role: "admin",
  factory_id: 1,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
});
const OLD_USER = userWithId(1);
const NEW_USER = userWithId(2);
const signIn = (user: User | null) => act(() => useUserStore.getState().setUser(user));

interface Row {
  id: number;
}
const OLD_ROWS: Row[] = [{ id: 1 }];
const NEW_ROWS: Row[] = [{ id: 2 }];

/** One table's page, fetched by a request that answers only when the test says so. */
function renderTable(initialPage = 1) {
  const requests: {
    page: unknown;
    signal: AbortSignal;
    answer: (rows: Row[]) => void;
    fail: () => void;
  }[] = [];
  const fetchData = (params: Record<string, unknown>, signal: AbortSignal) =>
    new Promise<{ data: Row[]; totalCount: number }>((resolve, reject) =>
      requests.push({
        page: params.page,
        signal,
        answer: (data) => resolve({ data, totalCount: 100 }),
        fail: () => reject(new UserFacingError("offline")),
      }),
    );
  // Next keeps a page the user left mounted but hidden.
  let isHidden = false;
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryProvider>
      <Activity mode={isHidden ? "hidden" : "visible"}>{children}</Activity>
    </QueryProvider>
  );
  const { result, rerender } = renderHook(
    ({ page }) => ({
      client: useQueryClient(),
      table: useTableQuery<Row>({
        tableId: TABLE_ID,
        fetchData,
        queryParams: { page },
        enabled: true,
      }),
    }),
    { wrapper, initialProps: { page: initialPage } },
  );
  const goToPage = (page: number) => rerender({ page });
  const setHidden = (hidden: boolean, page: number) => {
    isHidden = hidden;
    rerender({ page });
  };
  const answer = async (request: number, rows: Row[]) => {
    await waitFor(() => expect(requests.length).toBeGreaterThan(request));
    requests[request].answer(rows);
    await waitFor(() => expect(result.current.table.data).toEqual(rows));
  };
  return { result, requests, goToPage, setHidden, answer };
}

beforeEach(() => {
  vi.mocked(http.get).mockReset();
  useUserStore.getState().setUser(OLD_USER);
});

test("a profile read that finds a different user still settles", async () => {
  const get = vi.mocked(http.get).mockResolvedValue({
    data: { data: { user: NEW_USER, factory: { id: 1 } } },
  });

  const { result } = renderHook(() => useMyProfile("settings", true), { wrapper: QueryProvider });

  await waitFor(() => expect(result.current.data?.user).toEqual(NEW_USER));
  expect(result.current.isLoading).toBe(false);
  expect(useUserStore.getState().user).toEqual(NEW_USER);
  expect(get).toHaveBeenCalledTimes(1);
});

test("a dialog already open drops the last user's profile when another one finds a new user", async () => {
  const session = (user: User) => ({ data: { data: { user, factory: { id: 1 } } } });
  const get = vi.mocked(http.get).mockResolvedValue(session(OLD_USER));
  const { result, rerender } = renderHook(
    ({ isSettingsOpen }) => ({
      account: useMyProfile("account", true),
      settings: useMyProfile("settings", isSettingsOpen),
    }),
    { wrapper: QueryProvider, initialProps: { isSettingsOpen: false } },
  );
  await waitFor(() => expect(result.current.account.data?.user).toEqual(OLD_USER));

  get.mockResolvedValue(session(NEW_USER));
  rerender({ isSettingsOpen: true });

  await waitFor(() => expect(result.current.settings.data?.user).toEqual(NEW_USER));
  await waitFor(() => expect(result.current.account.data?.user).toEqual(NEW_USER));
  expect(get).toHaveBeenCalledTimes(3);
});

test("a table on screen drops the last user's rows at once and asks again", async () => {
  const { result, requests, answer } = renderTable();
  await answer(0, OLD_ROWS);

  signIn(NEW_USER);

  await waitFor(() => expect(result.current.table).toMatchObject({ data: [], loading: true }));
  expect(requests).toHaveLength(2);
  await answer(1, NEW_ROWS);
  expect(result.current.table).toMatchObject({ loading: false, isRefreshing: false });
});

test("a table asks while the browser says it is offline, and shows the failure", async () => {
  onlineManager.setOnline(false);
  try {
    const { result, requests } = renderTable();
    await waitFor(() => expect(requests).toHaveLength(1));
    requests[0].fail();
    await waitFor(() =>
      expect(result.current.table).toMatchObject({ error: "offline", loading: false }),
    );
  } finally {
    onlineManager.setOnline(true);
  }
});

test("a next page still loading shows none of the last user's rows", async () => {
  const { result, requests, goToPage, answer } = renderTable();
  await answer(0, OLD_ROWS);
  goToPage(2);
  await waitFor(() => expect(requests).toHaveLength(2));
  expect(result.current.table).toMatchObject({ data: OLD_ROWS, isPrevious: true });

  signIn(NEW_USER);

  await waitFor(() => expect(result.current.table).toMatchObject({ data: [], loading: true }));
  expect(requests.map(({ page }) => page)).toEqual([1, 2, 2]);
  expect(requests[1].signal.aborted).toBe(true);
  await answer(2, NEW_ROWS);
  // The first page is the last user's too.
  goToPage(1);
  expect(result.current.table).toMatchObject({ data: NEW_ROWS, isPrevious: true });
});

test("the last user's rows are gone whichever page was opened first", async () => {
  const { result, requests, goToPage, answer } = renderTable(2);
  await waitFor(() => expect(requests).toHaveLength(1));
  requests[0].fail();
  await waitFor(() => expect(result.current.table.error).toBe("offline"));
  goToPage(1);
  await answer(1, OLD_ROWS);
  goToPage(2);
  await waitFor(() => expect(requests).toHaveLength(3));
  expect(result.current.table).toMatchObject({ data: OLD_ROWS, isPrevious: true });

  signIn(NEW_USER);

  await waitFor(() => expect(result.current.table).toMatchObject({ data: [], loading: true }));
});

test("a page left open in the background comes back without the last user's rows", async () => {
  const { result, requests, setHidden, answer } = renderTable();
  await answer(0, OLD_ROWS);
  setHidden(true, 1);

  signIn(NEW_USER);
  // Nobody is looking at it, so it isn't fetched until it is shown again.
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  expect(requests).toHaveLength(1);
  setHidden(false, 1);

  await waitFor(() => expect(requests).toHaveLength(2));
  expect(result.current.table).toMatchObject({ data: [], loading: true });
});

test("a page left while its next rows were loading comes back without the last user's rows", async () => {
  const { result, requests, goToPage, setHidden, answer } = renderTable();
  await answer(0, OLD_ROWS);
  goToPage(2);
  await waitFor(() => expect(requests).toHaveLength(2));
  setHidden(true, 2);

  signIn(NEW_USER);
  setHidden(false, 2);

  expect(result.current.table).toMatchObject({ data: [], loading: true });
});

test("rows that already left the cache don't come back for the next user", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    const { result, answer, setHidden } = renderTable();
    await answer(0, OLD_ROWS);
    setHidden(true, 1);
    // Past the five minutes an unused query stays cached. The page itself still remembers it.
    await act(() => vi.advanceTimersByTimeAsync(6 * 60 * 1000));

    signIn(NEW_USER);
    setHidden(false, 1);

    expect(result.current.table).toMatchObject({ data: [], loading: true });
  } finally {
    vi.useRealTimers();
  }
});

test("the dashboard doesn't show the last user's totals while the new ones load", async () => {
  const day = (date: number) => ({ from: new Date(2026, 0, date), to: new Date(2026, 0, date) });
  vi.mocked(http.get)
    .mockResolvedValueOnce({ data: { data: { owner: "old" } } })
    .mockReturnValue(new Promise(() => {}));
  const { result, rerender } = renderHook(({ range }) => useDashboardStats(range), {
    wrapper: QueryProvider,
    initialProps: { range: day(1) },
  });
  await waitFor(() => expect(result.current.data).toEqual({ owner: "old" }));
  rerender({ range: day(2) });
  expect(result.current).toMatchObject({ data: { owner: "old" }, isPlaceholderData: true });

  signIn(NEW_USER);

  expect(result.current.data).toBeUndefined();
});

test("a cached list nobody is using is removed", async () => {
  const { result, answer } = renderTable();
  await answer(0, OLD_ROWS);
  const { client } = result.current;
  client.setQueryData(queryKeys.filterOptions("users"), [{ id: 7, name: "Asha" }]);

  signIn(NEW_USER);

  expect(client.getQueryState(queryKeys.filterOptions("users"))).toBeUndefined();
});

test("the same user again, or signing out, drops nothing", async () => {
  const { result, requests, answer } = renderTable();
  await answer(0, OLD_ROWS);

  signIn({ ...OLD_USER, name: "Renamed" });
  signIn(null);

  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  expect(requests).toHaveLength(1);
  expect(result.current.table).toMatchObject({ data: OLD_ROWS, isRefreshing: false });

  signIn(NEW_USER);
  await waitFor(() => expect(result.current.table).toMatchObject({ data: [], loading: true }));
});

test("a request made before the first sign-in is known is not made twice", async () => {
  useUserStore.getState().setUser(null);
  const { requests, answer } = renderTable();
  await waitFor(() => expect(requests).toHaveLength(1));

  signIn(NEW_USER);

  await answer(0, NEW_ROWS);
  expect(requests).toHaveLength(1);
});
