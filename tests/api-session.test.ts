import { expect, test, vi } from "vitest";
import { NextResponse } from "next/server";
import { AuthError, getAuthSession } from "../lib/auth/index.ts";
import { anonymousLimiter } from "../lib/rate-limit/index.ts";

vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabase: {} }));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/auth/index.ts")>()),
  getAuthSession: vi.fn(),
}));

const { handleApiRoute } = await import("../lib/api/route-handlers.ts");

const handler = vi.fn(async () => NextResponse.json({ ok: true }));
const route = handleApiRoute(handler, anonymousLimiter);

// Each request comes from its own address, so the signed-out limit only trips where a test wants it.
let ip = 0;
const call = (address = `10.2.0.${++ip}`) =>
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
