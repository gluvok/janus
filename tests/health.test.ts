import { beforeEach, expect, test, vi } from "vitest";

const { queryResult } = vi.hoisted(() => ({
  queryResult: { error: null as { message: string } | null },
}));

vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("@/lib/supabase", () => ({
  supabase: { from: () => ({ select: () => ({ limit: async () => queryResult }) }) },
}));

const { GET } = await import("../app/api/health/route.ts");

let ip = 0;
// Each test calls from its own address, so one test's requests never count against another's.
let address = "";
const check = () =>
  GET(new Request("http://localhost/api/health", { headers: { "x-forwarded-for": address } }));

beforeEach(() => {
  queryResult.error = null;
  address = `203.0.113.${++ip}`;
});

test("a reachable database answers 200 ok and is never cached", async () => {
  const res = await check();

  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ status: "ok" });
  expect(res.headers.get("cache-control")).toBe("no-store");
});

test("a failed query answers 503 without the error detail", async () => {
  queryResult.error = { message: "connection refused to db.internal:5432" };
  vi.spyOn(console, "error").mockImplementation(() => {});

  const res = await check();

  expect(res.status).toBe(503);
  expect(await res.json()).toEqual({ status: "error" });
  expect(res.headers.get("cache-control")).toBe("no-store");
});

test("one address is refused after six checks in a minute", async () => {
  for (let i = 0; i < 6; i++) expect((await check()).status).toBe(200);

  const refused = await check();
  expect(refused.status).toBe(429);
  expect(refused.headers.get("retry-after")).toMatch(/^\d+$/);
  expect(refused.headers.get("cache-control")).toBe("no-store");
});
