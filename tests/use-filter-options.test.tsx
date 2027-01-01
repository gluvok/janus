// @vitest-environment jsdom
import { act, waitFor } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import {
  useFilterOptions,
  usePrefetchFilterOptions,
  useUpdateFilterOptions,
} from "@/hooks/use-filter-options";
import { http } from "@/lib/http";
import { queryKeys } from "@/lib/query-keys";
import { newQueryClient, renderHookWithClient } from "./helpers/query-client.tsx";

vi.mock("@/lib/http", () => ({ http: { get: vi.fn() } }));

const CENTERS = [{ id: 1, name: "North gate" }];
const USERS = [{ id: 7, name: "Asha" }];
const get = vi.mocked(http.get);
const requestsFor = (kind: string) => get.mock.calls.filter(([url]) => url.includes(kind)).length;

beforeEach(() => {
  get.mockReset();
  get.mockImplementation(async (url) => ({
    data: { data: url.includes("centers") ? CENTERS : USERS },
  }));
});

test("every filter on screen shares one request per list", async () => {
  const { result } = renderHookWithClient(() => [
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

test("a failed load stops loading and leaves the lists empty", async () => {
  get.mockRejectedValue(new Error("offline"));

  const { result } = renderHookWithClient(() => useFilterOptions({ includeUsers: false }));

  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current).toMatchObject({ centers: [], users: [] });
});

test("a list that failed once is retried quietly by the next page", async () => {
  get.mockRejectedValue(new Error("offline"));
  const client = newQueryClient();
  const first = renderHookWithClient(() => useFilterOptions({ includeUsers: false }), client);
  await waitFor(() => expect(first.result.current.loading).toBe(false));
  first.unmount();

  const second = renderHookWithClient(() => useFilterOptions({ includeUsers: false }), client);

  expect(second.result.current.loading).toBe(false);
  await waitFor(() => expect(requestsFor("centers")).toBe(2));
});

test("saved records patch the cached list in name order without fetching again", async () => {
  const { result } = renderHookWithClient(() => ({
    options: useFilterOptions({ includeUsers: true }),
    users: useUpdateFilterOptions("users"),
    centers: useUpdateFilterOptions("centers"),
  }));
  await waitFor(() => expect(result.current.options.loading).toBe(false));

  act(() => result.current.users.upsert({ id: 8, name: "Zoya" }));
  act(() => result.current.users.upsert({ id: 9, name: "Bilal" }));
  act(() => result.current.users.upsert({ id: 7, name: "Yusuf" }));
  // Query observers are notified on the next tick, so the hook re-renders after the patch.
  await waitFor(() =>
    expect(result.current.options.users).toEqual([
      { id: 9, name: "Bilal" },
      { id: 7, name: "Yusuf" },
      { id: 8, name: "Zoya" },
    ]),
  );

  act(() => result.current.users.remove(7));
  await waitFor(() =>
    expect(result.current.options.users).toEqual([
      { id: 9, name: "Bilal" },
      { id: 8, name: "Zoya" },
    ]),
  );

  act(() => result.current.centers.upsert({ id: 1, name: "South gate" }));
  await waitFor(() =>
    expect(result.current.options.centers).toEqual([{ id: 1, name: "South gate" }]),
  );

  expect(requestsFor("users")).toBe(1);
  expect(requestsFor("centers")).toBe(1);
});

test("a list that isn't cached yet is left alone", () => {
  const client = newQueryClient();
  const { result } = renderHookWithClient(() => useUpdateFilterOptions("users"), client);

  act(() => result.current.upsert({ id: 8, name: "Zoya" }));

  expect(client.getQueryData(queryKeys.filterOptions("users"))).toBeUndefined();
});

test("a page opened later reuses fresh cached lists without refetching", async () => {
  const client = newQueryClient();
  const first = renderHookWithClient(() => useFilterOptions({ includeUsers: true }), client);
  await waitFor(() => expect(first.result.current.loading).toBe(false));
  first.unmount();

  get.mockImplementation(async (url) => ({
    data: { data: url.includes("centers") ? [{ id: 1, name: "South gate" }] : USERS },
  }));
  const second = renderHookWithClient(() => useFilterOptions({ includeUsers: true }), client);

  expect(second.result.current).toMatchObject({ loading: false, centers: CENTERS, users: USERS });
  expect(requestsFor("centers")).toBe(1);
  expect(requestsFor("users")).toBe(1);
});

test("a stale list re-fetch that fails keeps the last lists and never shows loading", async () => {
  const client = newQueryClient();
  const first = renderHookWithClient(() => useFilterOptions({ includeUsers: true }), client);
  await waitFor(() => expect(first.result.current.loading).toBe(false));
  first.unmount();

  await client.invalidateQueries({ queryKey: queryKeys.filterOptions("centers") });
  await client.invalidateQueries({ queryKey: queryKeys.filterOptions("users") });
  get.mockRejectedValue(new Error("offline"));
  const second = renderHookWithClient(() => useFilterOptions({ includeUsers: true }), client);

  expect(second.result.current.loading).toBe(false);
  await waitFor(() => expect(requestsFor("users")).toBe(2));
  await waitFor(() => expect(client.isFetching()).toBe(0));
  expect(second.result.current).toMatchObject({ loading: false, centers: CENTERS, users: USERS });
});

test("the lists are fetched before any table asks", async () => {
  const client = newQueryClient();
  renderHookWithClient(() => usePrefetchFilterOptions(), client);
  await waitFor(() => expect(client.isFetching()).toBe(0));
  expect(requestsFor("centers")).toBe(1);
  expect(requestsFor("users")).toBe(1);

  const table = renderHookWithClient(() => useFilterOptions({ includeUsers: true }), client);

  expect(table.result.current).toMatchObject({ loading: false, centers: CENTERS, users: USERS });
});

test("a failed prefetch is not fatal", async () => {
  get.mockRejectedValueOnce(new Error("offline")).mockRejectedValueOnce(new Error("offline"));
  const client = newQueryClient();
  renderHookWithClient(() => usePrefetchFilterOptions(), client);
  await waitFor(() => expect(client.isFetching()).toBe(0));

  const table = renderHookWithClient(() => useFilterOptions({ includeUsers: true }), client);

  await waitFor(() =>
    expect(table.result.current).toMatchObject({ centers: CENTERS, users: USERS }),
  );
});
