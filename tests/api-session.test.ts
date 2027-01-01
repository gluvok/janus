import { beforeEach, expect, test, vi } from "vitest";
import { NextResponse } from "next/server";
import { executeEntityQuery } from "../lib/api/query/entity-query.ts";
import { anonymousLimiter } from "../lib/rate-limit/index.ts";
import { supabase } from "../lib/supabase.ts";
import { freshIp } from "./helpers/requests.ts";
import { issueSessionToken } from "./helpers/session-token.ts";
import { sessionLookupClient } from "./helpers/supabase.ts";

vi.mock("@/lib/supabase", () => ({ supabase: { from: vi.fn() } }));

const { handleApiRoute } = await import("../lib/api/route-handlers.ts");

const handler = vi.fn(async () => NextResponse.json({ ok: true }));
const route = handleApiRoute(handler, anonymousLimiter);

const lookedUp = vi.fn();
const answerLookups = (result: Parameters<typeof sessionLookupClient>[0]) =>
  vi.mocked(supabase.from).mockImplementation(sessionLookupClient(result, lookedUp).from as never);

beforeEach(() => {
  vi.stubEnv("SUPABASE_SECRET_KEY", "test-secret");
  lookedUp.mockClear();
  // No session exists unless a test says otherwise.
  answerLookups({ data: null, error: null });
});

// Each request comes from its own address, so the signed-out limit only trips where a test wants it.
const call = (token: string, address = freshIp("10.2.0")) =>
  route(
    new Request("http://mesto.example/api/centers", {
      headers: {
        host: "mesto.example",
        cookie: `mesto_session=${token}`,
        "x-forwarded-for": address,
      },
    }),
  );

test("a revoked session cookie is a 401 that clears the cookie", async () => {
  const { token, storedHash } = await issueSessionToken();
  const response = await call(token);
  expect(response.status).toBe(401);
  expect(lookedUp).toHaveBeenCalledExactlyOnceWith("token_hash", storedHash);
  expect(response.headers.get("set-cookie")).toMatch(/mesto_session=;/);
  expect(handler).not.toHaveBeenCalled();
});

test("made-up session cookies count against the signed-out limit and are never looked up", async () => {
  const statuses = [];
  for (let i = 0; i < 31; i++) statuses.push((await call("made-up", "10.3.0.1")).status);
  expect(statuses.slice(0, 30).every((s) => s === 401)).toBe(true);
  expect(statuses[30]).toBe(429);
  expect(lookedUp).not.toHaveBeenCalled();
});

test("a failed session lookup is a 503 that keeps the cookie", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { token } = await issueSessionToken();
  answerLookups({ data: null, error: { message: "timeout" } });
  const response = await call(token);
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
    allowAll: true,
  });

  expect(response.status).toBe(200);
  expect(eq).toHaveBeenCalledWith("factory_id", 7);
});
