import { expect, test, vi } from "vitest";
import { loginAttemptLimiter } from "../lib/rate-limit/index.ts";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/lib/supabase", () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));

const { POST: login } = await import("../app/api/auth/login/route.ts");
const { POST: logout } = await import("../app/api/auth/logout/route.ts");

const post = (path: string, headers: Record<string, string>, body = "{}") =>
  new Request(`http://mesto.example${path}`, {
    method: "POST",
    headers: { host: "mesto.example", "content-type": "application/json", ...headers },
    body,
  });

test("login and logout refuse a cross-site post", async () => {
  const evil = { origin: "https://evil.example", "x-real-ip": "203.0.113.10" };

  for (const route of [login, logout]) {
    const res = await route(post("/api/auth", evil));
    expect(res.status).toBe(403);
  }
});

test("malformed login bodies still count against the address", async () => {
  const headers = { origin: "http://mesto.example", "x-real-ip": "203.0.113.11" };

  for (let i = 0; i < loginAttemptLimiter.memory.points; i++) {
    expect((await login(post("/api/auth/login", headers, "not json"))).status).toBe(400);
  }
  expect((await login(post("/api/auth/login", headers, "not json"))).status).toBe(429);
});
