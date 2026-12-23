import { expect, test, vi } from "vitest";
import { NextResponse } from "next/server";
import { AuthError, getAuthSession } from "../lib/auth/index.ts";
import { executeEntityQuery } from "../lib/api/query/entity-query.ts";
import { anonymousLimiter } from "../lib/rate-limit/index.ts";
import { supabase } from "../lib/supabase.ts";
import { freshIp } from "./helpers/requests.ts";

vi.mock("@/lib/supabase", () => ({ supabase: { from: vi.fn() } }));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/auth/index.ts")>()),
  getAuthSession: vi.fn(),
}));

const { handleApiRoute } = await import("../lib/api/route-handlers.ts");

const handler = vi.fn(async () => NextResponse.json({ ok: true }));
const route = handleApiRoute(handler, anonymousLimiter);

// Each request comes from its own address, so the signed-out limit only trips where a test wants it.
const call = (address = freshIp("10.2.0")) =>
  route(
    new Request("http://mesto.example/api/centers", {
      headers: {
        host: "mesto.example",
        cookie: "mesto_session=made-up",
        "x-forwarded-for": address,
      },
    }),
  );

test("a revoked session cookie is a 401 that clears the cookie", async () => {
  vi.mocked(getAuthSession).mockRejectedValue(new AuthError("Unauthorized", 401));
  const response = await call();
  expect(response.status).toBe(401);
  expect(response.headers.get("set-cookie")).toMatch(/mesto_session=;/);
  expect(handler).not.toHaveBeenCalled();
});

test("made-up session cookies count against the signed-out limit", async () => {
  vi.mocked(getAuthSession).mockRejectedValue(new AuthError("Unauthorized", 401));
  const statuses = [];
  for (let i = 0; i < 31; i++) statuses.push((await call("10.3.0.1")).status);
  expect(statuses.slice(0, 30).every((s) => s === 401)).toBe(true);
  expect(statuses[30]).toBe(429);
});

test("a failed session lookup is a 503 that keeps the cookie", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(getAuthSession).mockRejectedValue(new Error("Session lookup failed: timeout"));
  const response = await call();
  expect(response.status).toBe(503);
  expect(response.headers.get("retry-after")).toBe("5");
  expect(response.headers.get("set-cookie")).toBeNull();
});

test.each(["", "?all=true"])("a session list%s only reads the caller's factory", async (search) => {
  const eq = vi.fn();
  const result = Promise.resolve({ data: [], count: 0, error: null });
  // Every builder method returns the builder, which resolves to an empty result.
  const query: object = new Proxy(result, {
    get: (target, method) => {
      if (method === "then") return target.then.bind(target);
      return method === "eq" ? eq.mockImplementation(() => query) : () => query;
    },
  });
  vi.mocked(supabase.from).mockReturnValue(query as never);

  const response = await executeEntityQuery({
    request: new Request(`http://mesto.example/api/centers${search}`),
    factoryId: 7,
    table: "centers",
    searchColumns: ["name"],
    allowedSortColumns: ["id"],
    defaultSort: { col: "id", ascending: false },
  });

  expect(response.status).toBe(200);
  expect(eq).toHaveBeenCalledWith("factory_id", 7);
});
