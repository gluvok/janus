import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { openDb } from "../device-ingest/sqlite-d1";

// The route's DB (`env.DB`) is swapped per test: a working D1 shim, or one that throws.
const state = vi.hoisted(() => ({
  db: null as unknown,
  logs: new Map<string, number[]>(),
  limiterDown: false,
  statements: [] as string[],
}));

vi.mock("void", () => ({ defineHandler: (handler: unknown) => handler }));
vi.mock("cloudflare:workers", () => ({
  env: {
    get DB() {
      return state.db;
    },
  },
}));
// In-memory stand-in for the rate-limit Durable Object, with the real sliding window.
vi.mock("../../durable-objects/rate-limit", async () => {
  const { slide } = await import("@/server/rate-limit/window");
  return {
    RateLimit: {
      get: (name: string) => ({
        hit: async (points: number, windowMs: number) => {
          if (state.limiterDown) throw new Error("Durable Object overloaded");
          const res = slide(state.logs.get(name) ?? [], Date.now(), points, windowMs);
          state.logs.set(name, res.hits);
          return { ok: res.ok, retryAfterMs: res.retryAfterMs };
        },
      }),
    },
  };
});

const { GET } = await import("../../routes/api/health");

/** A D1 stand-in that runs the statement on a real SQLite, or throws the given error. */
function d1(failure?: Error) {
  const sqlite = openDb();
  return {
    prepare: (sql: string) => ({
      first: async () => {
        state.statements.push(sql);
        if (failure) throw failure;
        return sqlite.prepare(sql).get() ?? null;
      },
    }),
  };
}

let ip = 0;
let address = "";
const check = (headers: Record<string, string> = { "CF-Connecting-IP": address }) =>
  GET({ req: { raw: new Request("http://localhost/api/health", { headers }) } } as never);

beforeEach(() => {
  state.db = d1();
  state.logs = new Map();
  state.limiterDown = false;
  state.statements = [];
  address = `203.0.113.${++ip}`;
});

afterEach(() => {
  vi.restoreAllMocks();
});

test("a reachable database answers 200 ok, is never cached, and runs the one-row probe", async () => {
  const res = (await check()) as Response;

  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ status: "ok" });
  expect(res.headers.get("cache-control")).toBe("no-store");
  expect(state.statements).toEqual(["SELECT id FROM factories LIMIT 1"]);
});

test("a failed query answers 503 with no detail, no-store, and logs the error", async () => {
  state.db = d1(new Error("connection refused to db.internal:5432"));
  const log = vi.spyOn(console, "error").mockImplementation(() => {});

  const res = (await check()) as Response;

  expect(res.status).toBe(503);
  const body = await res.text();
  expect(JSON.parse(body)).toEqual({ status: "error" });
  expect(body).not.toContain("db.internal");
  expect(res.headers.get("cache-control")).toBe("no-store");
  expect(log).toHaveBeenCalledWith(
    "[GET /api/health] Database check failed:",
    expect.objectContaining({ message: "connection refused to db.internal:5432" }),
  );
});

test("one address is refused after six checks in a minute, with Retry-After and no-store", async () => {
  for (let i = 0; i < 6; i++) expect(((await check()) as Response).status).toBe(200);

  const refused = (await check()) as Response;
  expect(refused.status).toBe(429);
  expect(refused.headers.get("retry-after")).toMatch(/^\d+$/);
  expect(refused.headers.get("cache-control")).toBe("no-store");
  expect(state.statements).toHaveLength(6);

  // Another address has its own budget.
  const other = (await check({ "CF-Connecting-IP": "198.51.100.9" })) as Response;
  expect(other.status).toBe(200);
});

test("a spoofed x-forwarded-for does not move a caller to a fresh budget", async () => {
  for (let i = 0; i < 6; i++) {
    await check({ "CF-Connecting-IP": address, "x-forwarded-for": `10.0.0.${i}` });
  }
  const refused = (await check({
    "CF-Connecting-IP": address,
    "x-forwarded-for": "10.9.9.9",
  })) as Response;
  expect(refused.status).toBe(429);
});

test("a limiter outage does not take the health check down", async () => {
  state.limiterDown = true;
  vi.spyOn(console, "error").mockImplementation(() => {});

  const res = (await check()) as Response;

  expect(res.status).toBe(200);
  expect(res.headers.get("cache-control")).toBe("no-store");
});
