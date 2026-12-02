// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { useFilterOptions, useInvalidateFilterOptions } from "@/hooks/use-filter-options";
import { http } from "@/lib/http";
import { useFilterOptionsStore } from "@/stores/use-filter-options-store";

vi.mock("@/lib/http", () => ({ http: { get: vi.fn() } }));

const CENTERS = [{ id: 1, name: "North gate" }];
const USERS = [{ id: 7, name: "Asha" }];
const get = vi.mocked(http.get);
const requestsFor = (kind: string) => get.mock.calls.filter(([url]) => url.includes(kind)).length;

function renderWithClient<T>(hook: () => T) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return renderHook(hook, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
}

afterEach(cleanup);

beforeEach(() => {
  get.mockReset();
  get.mockImplementation(async (url) => ({
    data: { data: url.includes("centers") ? CENTERS : USERS },
  }));
  useFilterOptionsStore.setState({ centers: null, users: null, factoryId: null });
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
  expect(useFilterOptionsStore.getState()).toMatchObject({ centers: CENTERS, users: USERS });
});

test("a saved list shows at once and a failed refresh keeps it", async () => {
  useFilterOptionsStore.setState({ centers: CENTERS });
  get.mockRejectedValue(new Error("offline"));

  const { result } = renderWithClient(() => useFilterOptions({ includeUsers: false }));

  expect(result.current).toMatchObject({ centers: CENTERS, users: [], loading: false });
  await waitFor(() => expect(requestsFor("centers")).toBe(1));
  expect(result.current.centers).toEqual(CENTERS);
});

test("invalidating a list fetches that list again", async () => {
  const { result } = renderWithClient(() => ({
    options: useFilterOptions({ includeUsers: true }),
    invalidateUsers: useInvalidateFilterOptions("users"),
  }));
  await waitFor(() => expect(result.current.options.loading).toBe(false));

  act(() => result.current.invalidateUsers());

  await waitFor(() => expect(requestsFor("users")).toBe(2));
  expect(requestsFor("centers")).toBe(1);
});
