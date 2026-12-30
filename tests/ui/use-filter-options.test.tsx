// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, test, vi, type Mock } from "vitest";
import {
  useFilterOptions,
  usePrefetchFilterOptions,
  useUpdateFilterOptions,
} from "@/hooks/use-filter-options";
import { fetch } from "void/client";

vi.mock("void/client", () => ({ fetch: vi.fn() }));

const CENTERS = [{ id: 1, name: "North gate" }];
const USERS = [{ id: "user-7", name: "Asha" }];
// The mock stands in for typed fetch, which only knows the real routes, so it is loosened here.
const get = vi.mocked(fetch) as unknown as Mock<
  (path: string, options?: unknown) => Promise<unknown>
>;
const requestsFor = (kind: string) => get.mock.calls.filter(([path]) => path.includes(kind)).length;

const newClient = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });

function renderWithClient<T>(hook: () => T, client = newClient()) {
  return renderHook(hook, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
}

beforeEach(() => {
  get.mockReset();
  get.mockImplementation(async (path) => ({ data: path.includes("centers") ? CENTERS : USERS }));
});

test("every filter on screen shares one request per list", async () => {
  const { result } = renderWithClient(() => [
    useFilterOptions({ includeUsers: true }),
    useFilterOptions({ includeUsers: true }),
    useFilterOptions({ includeUsers: false }),
  ]);
  expect(result.current[0].loading).toBe(true);

  await waitFor(() => expect(result.current[0].loading).toBe(false));

  expect(requestsFor("centers")).toBe(1);
  expect(requestsFor("users")).toBe(1);
  expect(result.current[1]).toMatchObject({ centers: CENTERS, users: USERS });
});

test("each list is one typed GET for every row, sorted by name, with no retry", async () => {
  const { result } = renderWithClient(() => useFilterOptions({ includeUsers: true }));
  await waitFor(() => expect(result.current.loading).toBe(false));

  for (const kind of ["centers", "users"]) {
    expect(get).toHaveBeenCalledWith(
      `/api/${kind}`,
      expect.objectContaining({ query: { all: "true", sort: "name.asc" }, retry: 0 }),
    );
  }
});

test("a failed load stops loading and leaves the lists empty", async () => {
  get.mockRejectedValue(new Error("offline"));

  const { result } = renderWithClient(() => useFilterOptions({ includeUsers: false }));

  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current).toMatchObject({ centers: [], users: [] });
});

test("a list that failed once is retried quietly by the next page", async () => {
  get.mockRejectedValue(new Error("offline"));
  const client = newClient();
  const first = renderWithClient(() => useFilterOptions({ includeUsers: false }), client);
  await waitFor(() => expect(first.result.current.loading).toBe(false));
  first.unmount();

  const second = renderWithClient(() => useFilterOptions({ includeUsers: false }), client);

  expect(second.result.current.loading).toBe(false);
  await waitFor(() => expect(requestsFor("centers")).toBe(2));
});

test("saved records patch the cached list in name order without fetching again", async () => {
  const { result } = renderWithClient(() => ({
    options: useFilterOptions({ includeUsers: true }),
    users: useUpdateFilterOptions("users"),
    centers: useUpdateFilterOptions("centers"),
  }));
  await waitFor(() => expect(result.current.options.loading).toBe(false));

  act(() => result.current.users.upsert({ id: "user-8", name: "Zoya" }));
  act(() => result.current.users.upsert({ id: "user-9", name: "Bilal" }));
  act(() => result.current.users.upsert({ id: "user-7", name: "Yusuf" }));
  // Query observers are notified on the next tick, so the hook re-renders after the patch.
  await waitFor(() =>
    expect(result.current.options.users).toEqual([
      { id: "user-9", name: "Bilal" },
      { id: "user-7", name: "Yusuf" },
      { id: "user-8", name: "Zoya" },
    ]),
  );

  act(() => result.current.users.remove(["user-7", "user-8"]));
  await waitFor(() =>
    expect(result.current.options.users).toEqual([{ id: "user-9", name: "Bilal" }]),
  );

  act(() => result.current.centers.upsert({ id: 1, name: "South gate" }));
  await waitFor(() =>
    expect(result.current.options.centers).toEqual([{ id: 1, name: "South gate" }]),
  );

  expect(requestsFor("users")).toBe(1);
  expect(requestsFor("centers")).toBe(1);
});

test("a list that isn't cached yet is left alone", () => {
  const { result } = renderWithClient(() => useUpdateFilterOptions("users"));

  act(() => result.current.upsert({ id: "user-8", name: "Zoya" }));

  expect(requestsFor("users")).toBe(0);
});

test("a page opened later shows the last lists at once and refreshes them quietly", async () => {
  const client = newClient();
  const first = renderWithClient(() => useFilterOptions({ includeUsers: true }), client);
  await waitFor(() => expect(first.result.current.loading).toBe(false));
  first.unmount();

  get.mockImplementation(async (path) => ({
    data: path.includes("centers") ? [{ id: 1, name: "South gate" }] : USERS,
  }));
  const second = renderWithClient(() => useFilterOptions({ includeUsers: true }), client);

  expect(second.result.current).toMatchObject({ loading: false, centers: CENTERS, users: USERS });
  await waitFor(() =>
    expect(second.result.current.centers).toEqual([{ id: 1, name: "South gate" }]),
  );
  expect(second.result.current.loading).toBe(false);
  expect(requestsFor("centers")).toBe(2);
  expect(requestsFor("users")).toBe(2);
});

test("a failed re-fetch keeps the last lists and never shows loading", async () => {
  const client = newClient();
  const first = renderWithClient(() => useFilterOptions({ includeUsers: true }), client);
  await waitFor(() => expect(first.result.current.loading).toBe(false));
  first.unmount();

  get.mockRejectedValue(new Error("offline"));
  const second = renderWithClient(() => useFilterOptions({ includeUsers: true }), client);

  expect(second.result.current.loading).toBe(false);
  await waitFor(() => expect(requestsFor("users")).toBe(2));
  await waitFor(() => expect(client.isFetching()).toBe(0));
  expect(second.result.current).toMatchObject({ loading: false, centers: CENTERS, users: USERS });
});

test("the lists are fetched before any table asks", async () => {
  const client = newClient();
  renderWithClient(() => usePrefetchFilterOptions(), client);
  await waitFor(() => expect(client.isFetching()).toBe(0));
  expect(requestsFor("centers")).toBe(1);
  expect(requestsFor("users")).toBe(1);

  const table = renderWithClient(() => useFilterOptions({ includeUsers: true }), client);

  expect(table.result.current).toMatchObject({ loading: false, centers: CENTERS, users: USERS });
});

test("a failed prefetch is not fatal", async () => {
  get.mockRejectedValueOnce(new Error("offline")).mockRejectedValueOnce(new Error("offline"));
  const client = newClient();
  renderWithClient(() => usePrefetchFilterOptions(), client);
  await waitFor(() => expect(client.isFetching()).toBe(0));

  const table = renderWithClient(() => useFilterOptions({ includeUsers: true }), client);

  await waitFor(() =>
    expect(table.result.current).toMatchObject({ centers: CENTERS, users: USERS }),
  );
});
