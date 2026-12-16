// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { createQueryClient } from "@/lib/query-client";

const { addToast } = vi.hoisted(() => ({ addToast: vi.fn() }));

vi.mock("@/components/ui/toast", () => ({ toast: { add: addToast } }));

const assign = vi.fn();

function at(pathname: string, search = "") {
  vi.stubGlobal("location", { pathname, search, assign });
}

/** Shaped like the FetchError typed fetch throws: an Error with the response's status and body. */
class FakeFetchError extends Error {
  readonly status: number;
  readonly data: unknown;

  constructor(status: number, data: unknown = { error: "nope" }) {
    super(`HTTP ${status}`);
    this.status = status;
    this.data = data;
  }
}
const fetchError = (status: number) => new FakeFetchError(status);

const SESSION_EXPIRED = {
  type: "error",
  title: "Session Expired",
  description: "Your session has expired. Please log in again.",
};

beforeEach(() => {
  addToast.mockReset();
  assign.mockReset();
  at("/entries", "?page=2");
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("query client defaults", () => {
  test("reads do not retry or refetch on their own", () => {
    expect(createQueryClient().getDefaultOptions().queries).toMatchObject({
      retry: false,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
    });
  });
});

describe("a 401 answer", () => {
  test("from a query toasts and sends the user to login, keeping where they were", async () => {
    await createQueryClient()
      .fetchQuery({
        queryKey: ["expired"],
        queryFn: () => Promise.reject(fetchError(401)),
      })
      .catch(() => undefined);

    expect(addToast).toHaveBeenCalledExactlyOnceWith(SESSION_EXPIRED);
    expect(assign).toHaveBeenCalledExactlyOnceWith(
      `/login?next=${encodeURIComponent("/entries?page=2")}`,
    );
  });

  test("from a mutation does the same", async () => {
    const client = createQueryClient();

    await client
      .getMutationCache()
      .build(client, { mutationFn: () => Promise.reject(fetchError(401)) })
      .execute(undefined)
      .catch(() => undefined);

    expect(addToast).toHaveBeenCalledExactlyOnceWith(SESSION_EXPIRED);
    expect(assign).toHaveBeenCalledExactlyOnceWith(
      `/login?next=${encodeURIComponent("/entries?page=2")}`,
    );
  });

  test("on the home page goes to /login with no next", async () => {
    at("/", "");

    await createQueryClient()
      .fetchQuery({ queryKey: ["home"], queryFn: () => Promise.reject(fetchError(401)) })
      .catch(() => undefined);

    expect(assign).toHaveBeenCalledExactlyOnceWith("/login");
  });

  test("does nothing on the login page, so a wrong password never bounces", async () => {
    at("/login", "?next=%2Fentries");
    await createQueryClient()
      .fetchQuery({ queryKey: ["login"], queryFn: () => Promise.reject(fetchError(401)) })
      .catch(() => undefined);

    expect(addToast).not.toHaveBeenCalled();
    expect(assign).not.toHaveBeenCalled();
  });
});

describe("any other failure", () => {
  test.each([
    ["a 403 FetchError", () => fetchError(403)],
    ["a 500 FetchError", () => fetchError(500)],
    ["a plain Error", () => new Error("HTTP 401")],
  ])("%s leaves the page alone", async (_name, make) => {
    await createQueryClient()
      .fetchQuery({ queryKey: ["other"], queryFn: () => Promise.reject(make()) })
      .catch(() => undefined);

    expect(addToast).not.toHaveBeenCalled();
    expect(assign).not.toHaveBeenCalled();
  });
});
