import argon2 from "argon2";
import { beforeEach, expect, test, vi } from "vitest";
import { getAuthSession } from "../lib/auth/index.ts";
import { loginAttemptLimiter } from "../lib/rate-limit/index.ts";
import { supabase } from "../lib/supabase.ts";
import { sameOriginRequest } from "./helpers/requests.ts";
import { sampleFactory, sampleUser } from "./validation/fixtures.ts";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/lib/supabase", () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/auth/index.ts")>()),
  getAuthSession: vi.fn(),
}));

const { POST: login } = await import("../app/api/auth/login/route.ts");
const { POST: logout } = await import("../app/api/auth/logout/route.ts");
const { PATCH: updateMe } = await import("../app/api/users/me/route.ts");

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

const password_hash = await argon2.hash("right-password");
const insertSession = vi.fn(async () => ({ error: null }));
const updateUser = vi.fn();

/** Answers every users lookup with one account, whose password is "right-password". */
beforeEach(() => {
  vi.stubEnv("SUPABASE_SECRET_KEY", "test-secret");
  insertSession.mockClear();
  updateUser.mockClear();
  const lookup = {
    eq: () => lookup,
    maybeSingle: async () => ({
      data: { ...sampleUser, password_hash, factory: sampleFactory },
      error: null,
    }),
  };
  vi.mocked(supabase.from).mockImplementation(
    (table: string) =>
      (table === "sessions"
        ? { insert: insertSession }
        : { select: () => lookup, update: updateUser }) as never,
  );
});

const loginWith = (username: string, password: string, ip: string) =>
  login(
    sameOriginRequest("/api/auth/login", {
      headers: { "x-forwarded-for": ip },
      body: { username, password },
    }),
  );

test("the right password signs in, without sending the password hash", async () => {
  const res = await loginWith("jane_op", "right-password", "203.0.113.20");

  expect(res.status).toBe(200);
  expect(res.headers.get("set-cookie")).toMatch(/mesto_session=[^;]+/);
  expect((await res.json()).data).toEqual({ user: sampleUser, factory: sampleFactory });
  expect(insertSession).toHaveBeenCalledTimes(1);
});

test("wrong passwords never sign in, and five of them lock the username", async () => {
  for (let i = 0; i < 5; i++) {
    expect((await loginWith("jane_op", "wrong-password", "203.0.113.21")).status).toBe(401);
  }
  expect((await loginWith("jane_op", "right-password", "203.0.113.21")).status).toBe(429);
  expect(insertSession).not.toHaveBeenCalled();
});

test("guesses sent all at once are held to the same five", async () => {
  const statuses = await Promise.all(
    Array.from({ length: 12 }, async () => {
      const res = await loginWith("jane_op", "wrong-password", "203.0.113.22");
      return res.status;
    }),
  );
  expect(statuses.filter((status) => status === 401)).toHaveLength(5);
  expect(statuses.filter((status) => status === 429)).toHaveLength(7);
});

test("a failed user lookup is a 500 that never locks the username", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const lookup = { eq: () => lookup, maybeSingle: async () => ({ data: null, error: {} }) };
  vi.mocked(supabase.from).mockReturnValue({ select: () => lookup } as never);

  for (let i = 0; i < 7; i++) {
    expect((await loginWith("jane_op", "right-password", "203.0.113.23")).status).toBe(500);
  }
});

test("an unknown username is refused like a wrong password", async () => {
  const lookup = { eq: () => lookup, maybeSingle: async () => ({ data: null, error: null }) };
  vi.mocked(supabase.from).mockReturnValue({ select: () => lookup } as never);

  const res = await loginWith("nobody", "right-password", "203.0.113.24");
  expect(res.status).toBe(401);
  expect((await res.json()).error).toBe("Invalid username or password.");
});

test("a username change with a wrong current password changes nothing", async () => {
  vi.mocked(getAuthSession).mockResolvedValue({ user: sampleUser, factory: sampleFactory });

  const res = await updateMe(
    sameOriginRequest("/api/users/me", {
      method: "PATCH",
      body: { name: "Jane Doe", username: "jane_new", currentPassword: "wrong-password" },
    }),
  );

  expect(res.status).toBe(400);
  expect((await res.json()).error).toBe("Current password is incorrect. Check it and try again.");
  expect(updateUser).not.toHaveBeenCalled();
  expect(insertSession).not.toHaveBeenCalled();
});
