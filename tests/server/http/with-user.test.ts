import type { CloudContext } from "void";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { ServiceError } from "@/server/http/errors";
import { withUser } from "@/server/http/with-user";

const auth = vi.hoisted(() => ({ user: null as Record<string, unknown> | null }));
const limiter = vi.hoisted(() => ({
  hits: [] as string[],
  verdict: { ok: true, retryAfterMs: 0 },
}));

// requireAuth as void/auth defines it: the user, or a thrown 401 HTTPException.
vi.mock("void/auth", () => ({
  requireAuth: () => {
    if (!auth.user) throw Object.assign(new Error("Unauthorized"), { status: 401 });
    return auth.user;
  },
}));

// The rate-limit Durable Object; enforce.ts and its 429 response stay real.
vi.mock("../../../durable-objects/rate-limit", () => ({
  RateLimit: {
    get: (name: string) => ({
      hit: async () => {
        limiter.hits.push(name);
        return limiter.verdict;
      },
    }),
  },
}));

const c = {} as CloudContext;
const operator = {
  id: "u-operator",
  email: "op@factory.invalid",
  emailVerified: false,
  name: "Asha Rao",
  username: "asha",
  role: "operator",
  factoryId: 4,
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

beforeEach(() => {
  auth.user = operator;
  limiter.hits = [];
  limiter.verdict = { ok: true, retryAfterMs: 0 };
});

afterEach(() => {
  vi.restoreAllMocks();
});

test("the handler gets only id, name, username, role and factoryId", async () => {
  const handler = vi.fn(async () => ({ data: "ok" }));

  const result = await withUser("read_users", handler)(c);

  expect(result).toEqual({ data: "ok" });
  expect(handler).toHaveBeenCalledWith(c, {
    id: "u-operator",
    name: "Asha Rao",
    username: "asha",
    role: "operator",
    factoryId: 4,
  });
  expect(limiter.hits).toEqual(["read_users:u-operator"]);
});

test("a user without a username reaches the handler with null", async () => {
  auth.user = { ...operator, username: undefined };
  const handler = vi.fn(() => null);

  await withUser("read_users", handler)(c);

  expect(handler).toHaveBeenCalledWith(c, expect.objectContaining({ username: null }));
});

test("signed out is a 401 before any limiter is spent", async () => {
  auth.user = null;
  const handler = vi.fn();

  const res = (await withUser("read_users", handler)(c)) as Response;

  expect(res.status).toBe(401);
  expect(await res.json()).toEqual({ error: "Unauthorized" });
  expect(limiter.hits).toEqual([]);
  expect(handler).not.toHaveBeenCalled();
});

test("a spent limit is a 429 with Retry-After, before the role check", async () => {
  limiter.verdict = { ok: false, retryAfterMs: 4_200 };
  const handler = vi.fn();

  const res = (await withUser("user_write", handler, { roles: ["admin"] })(c)) as Response;

  expect(res.status).toBe(429);
  expect(res.headers.get("Retry-After")).toBe("5");
  expect(await res.json()).toEqual({ error: "Too many requests. Try again in 5 seconds." });
  expect(handler).not.toHaveBeenCalled();
});

test("a role outside `roles` is a 403 Forbidden, after the limiter", async () => {
  const handler = vi.fn();

  const res = (await withUser("user_write", handler, { roles: ["admin"] })(c)) as Response;

  expect(res.status).toBe(403);
  expect(await res.text()).toBe('{"error":"Forbidden"}');
  expect(limiter.hits).toEqual(["user_write:u-operator"]);
  expect(handler).not.toHaveBeenCalled();
});

test("a role inside `roles` reaches the handler", async () => {
  const handler = vi.fn(() => "done");

  expect(await withUser("void", handler, { roles: ["manager", "operator"] })(c)).toBe("done");
});

test("a known throw keeps its status and message", async () => {
  const res = (await withUser("read_users", () => {
    throw new ServiceError("User not found or has been deleted.", 404);
  })(c)) as Response;

  expect(res.status).toBe(404);
  expect(await res.json()).toEqual({ error: "User not found or has been deleted." });
});

test("an internal throw is masked to 500 and logged once", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const err = new Error("D1_ERROR: SELECT password FROM account");

  const res = (await withUser("read_users", async () => {
    throw err;
  })(c)) as Response;

  expect(res.status).toBe(500);
  expect(await res.text()).toBe('{"error":"Internal Server Error"}');
  expect(log).toHaveBeenCalledTimes(1);
  expect(log).toHaveBeenCalledWith("[API Error]", err);
});
