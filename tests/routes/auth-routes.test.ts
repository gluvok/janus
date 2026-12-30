// Ported from MIG/tests/auth-routes.test.ts: POST /api/login and POST /api/logout with Better
// Auth's handler and signOut mocked, enforce.ts real over an in-memory limiter, D1 on node:sqlite.
import { verifyPassword } from "better-auth/crypto";
import fc from "fast-check";
import type { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { updateMe } from "@/server/users/me";
import { insertStaffStatements, staffRows } from "@/server/users/staff-account";

import { asD1, openDb } from "../device-ingest/sqlite-d1";

const mocks = vi.hoisted(() => ({
  db: undefined as unknown as D1Database,
  handler: vi.fn(async (_request: Request): Promise<Response> => new Response(null)),
  signOut: vi.fn(
    async (_init: { headers: Headers; asResponse?: true }): Promise<Response> => new Response(null),
  ),
  sessionUser: null as Record<string, unknown> | null,
  sessionId: null as string | null,
  logs: new Map<string, number[]>(),
  broken: false,
}));

vi.mock("void", () => ({ defineHandler: <T>(handler: T) => handler }));
vi.mock("void/auth", () => ({
  getAuth: () => ({ handler: mocks.handler, api: { signOut: mocks.signOut } }),
  requireAuth: () => {
    if (!mocks.sessionUser) throw Object.assign(new Error("Unauthorized"), { status: 401 });
    return mocks.sessionUser;
  },
  getSession: () =>
    mocks.sessionUser && mocks.sessionId
      ? { user: mocks.sessionUser, session: { id: mocks.sessionId } }
      : null,
}));
vi.mock("cloudflare:workers", () => ({
  env: {
    get DB() {
      return mocks.db;
    },
  },
}));
vi.mock("../../durable-objects/rate-limit", async () => {
  const { slide } = await import("@/server/rate-limit/window");
  const check = () => {
    if (mocks.broken) throw new Error("Durable Object unreachable");
  };
  const look = (name: string, points: number, windowMs: number) =>
    slide(mocks.logs.get(name) ?? [], Date.now(), points, windowMs);
  const spend = (name: string, points: number, windowMs: number) => {
    const res = look(name, points, windowMs);
    mocks.logs.set(name, res.hits);
    return { ok: res.ok, retryAfterMs: res.retryAfterMs };
  };
  return {
    RateLimit: {
      get: (name: string) => ({
        hit: async (points: number, windowMs: number) => (check(), spend(name, points, windowMs)),
        peek: async (points: number, windowMs: number) => {
          check();
          const { ok, retryAfterMs } = look(name, points, windowMs);
          return { ok, retryAfterMs };
        },
        fail: async (points: number, windowMs: number) => {
          check();
          spend(name, points, windowMs);
        },
        clear: async () => {
          check();
          mocks.logs.delete(name);
        },
      }),
    },
  };
});

const { POST: loginRoute } = await import("../../routes/api/login");
const { POST: logoutRoute } = await import("../../routes/api/logout");
const meRoute = await import("../../routes/api/users/me");

type FakeContext = {
  req: { raw: Request; url: string };
  json: (body: unknown, status?: number) => Response;
};
const call = (route: unknown, request: Request) =>
  (route as (c: FakeContext) => Promise<Response>)({
    req: { raw: request, url: request.url },
    json: (body, status = 200) => Response.json(body, { status }),
  });

const ORIGIN = "http://janus.example";
const PASSWORD = "secret-1";
const SESSION_COOKIE = "better-auth.session_token=abc; Path=/; HttpOnly; SameSite=Lax";
const CLEARED_COOKIE = "better-auth.session_token=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax";

const post = (path: string, ip: string, body: string, headers: Record<string, string> = {}) =>
  new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: ORIGIN,
      "CF-Connecting-IP": ip,
      ...headers,
    },
    body,
  });
const login = (ip: string, username: string, password: string) =>
  call(loginRoute, post("/api/login", ip, JSON.stringify({ username, password })));
const logout = (ip: string, cookie?: string) =>
  call(logoutRoute, post("/api/logout", ip, "", cookie ? { cookie } : {}));

let sqlite: DatabaseSync;
let userId: string;
let factoryId: number;

// Better Auth's /sign-in/username over the shim: lowercased username, password checked as typed.
async function signInOnShim(request: Request): Promise<Response> {
  const { username, password } = (await request.json()) as { username: string; password: string };
  const row = sqlite
    .prepare(
      `SELECT u.id, a.password AS hash FROM "user" u JOIN account a ON a.userId = u.id
       WHERE u.username = ?`,
    )
    .get(username.toLowerCase());
  if (!row || !(await verifyPassword({ hash: String(row.hash), password }))) {
    return Response.json({ message: "Invalid username or password" }, { status: 401 });
  }
  return Response.json(
    { token: "t", user: { id: row.id } },
    { headers: { "set-cookie": SESSION_COOKIE } },
  );
}

beforeEach(async () => {
  sqlite = openDb();
  mocks.db = asD1(sqlite);
  factoryId = Number(
    sqlite
      .prepare("INSERT INTO factories (name, api_key_hash) VALUES (?, ?)")
      .run("Factory One", "1".repeat(64)).lastInsertRowid,
  );
  const rows = await staffRows([
    { username: "Admin", name: "Admin One", role: "admin", factoryId, password: PASSWORD },
  ]);
  await mocks.db.batch(insertStaffStatements(mocks.db, rows));
  userId = rows.user[0].id;

  mocks.logs.clear();
  mocks.broken = false;
  mocks.sessionUser = null;
  mocks.sessionId = null;
  mocks.handler.mockReset();
  mocks.handler.mockImplementation(signInOnShim);
  mocks.signOut.mockReset();
  mocks.signOut.mockResolvedValue(
    Response.json({ success: true }, { headers: { "set-cookie": CLEARED_COOKIE } }),
  );
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => vi.restoreAllMocks());

describe("POST /api/login", () => {
  it("signs in: user and factory, Set-Cookie passed through, failures cleared", async () => {
    mocks.logs.set("login_fail:admin|203.0.113.1", [Date.now()]);

    const res = await login("203.0.113.1", "  ADMIN ", PASSWORD);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      data: {
        user: { id: userId, name: "Admin One", username: "admin", role: "admin", factoryId },
        factory: expect.objectContaining({ id: factoryId, name: "Factory One" }),
      },
      message: "Logged in successfully",
    });
    expect(res.headers.getSetCookie()).toEqual([SESSION_COOKIE]);
    expect(mocks.logs.has("login_fail:admin|203.0.113.1")).toBe(false);
    const forwarded = mocks.handler.mock.calls[0][0];
    expect(new URL(forwarded.url).pathname).toBe("/api/auth/sign-in/username");
  });

  it("answers a wrong password with one 401 message and records the failure", async () => {
    const res = await login("203.0.113.2", "admin", "wrong-pw");

    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Invalid username or password." });
    expect(res.headers.getSetCookie()).toEqual([]);
    expect(mocks.logs.get("login_fail:admin|203.0.113.2")).toHaveLength(1);
  });

  it("F4: five failures mixing Admin and admin from one address lock the sixth", async () => {
    for (const name of ["Admin", "admin", "ADMIN", " admin", "aDmIn"]) {
      expect((await login("203.0.113.3", name, "wrong-pw")).status).toBe(401);
    }

    const sixth = await login("203.0.113.3", "admin", PASSWORD);
    expect(sixth.status).toBe(429);
    expect(sixth.headers.get("Retry-After")).toMatch(/^\d+$/);
    expect(mocks.handler).toHaveBeenCalledTimes(5);
    // Another address still has its own budget.
    expect((await login("203.0.113.4", "admin", PASSWORD)).status).toBe(200);
  });

  it("keys failures the same for every case and padding of a username", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.boolean(), { minLength: 5, maxLength: 5 }),
        fc.nat(3),
        fc.nat(3),
        async (upper, before, after) => {
          mocks.logs.clear();
          const variant = [..."admin"].map((ch, i) => (upper[i] ? ch.toUpperCase() : ch)).join("");
          await login("198.51.100.7", `${" ".repeat(before)}${variant}${" ".repeat(after)}`, "x");
          const failKeys = [...mocks.logs.keys()].filter((k) => k.startsWith("login_fail:"));
          expect(failKeys).toEqual(["login_fail:admin|198.51.100.7"]);
        },
      ),
      { numRuns: 25 },
    );
  });

  it("counts malformed bodies against the address: first-issue 400s, then 429", async () => {
    const bad = () => call(loginRoute, post("/api/login", "203.0.113.5", "not json"));
    for (let i = 0; i < 30; i++) {
      const res = await bad();
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: expect.any(String) });
    }
    expect((await bad()).status).toBe(429);

    const empty = await login("203.0.113.6", " ", PASSWORD);
    expect(await empty.json()).toEqual({ error: "Enter your username" });
    expect(mocks.handler).not.toHaveBeenCalled();
  });

  it("fails closed: an unreachable limiter answers 429 and never signs in", async () => {
    mocks.broken = true;

    const res = await login("203.0.113.7", "admin", PASSWORD);

    expect(res.status).toBe(429);
    expect(mocks.handler).not.toHaveBeenCalled();
  });

  it("keeps Better Auth's 429 and masks its 5xx as 502, recording neither", async () => {
    mocks.handler.mockResolvedValueOnce(new Response(null, { status: 429 }));
    const limited = await login("203.0.113.8", "admin", PASSWORD);
    expect(limited.status).toBe(429);
    expect(await limited.json()).toEqual({ error: "Too many attempts, try again shortly" });

    mocks.handler.mockResolvedValueOnce(new Response("db down", { status: 500 }));
    const broken = await login("203.0.113.8", "admin", PASSWORD);
    expect(broken.status).toBe(502);
    expect(await broken.json()).toEqual({ error: "Sign-in is unavailable, try again later" });
    expect(mocks.logs.has("login_fail:admin|203.0.113.8")).toBe(false);
  });

  it("revokes the new session and keeps recorded failures when the account cannot be read", async () => {
    const key = "login_fail:admin|203.0.113.10";
    const signedInAs = (body: string) =>
      new Response(body, { headers: { "set-cookie": SESSION_COOKIE } });

    for (const body of [JSON.stringify({ user: { id: crypto.randomUUID() } }), "not json"]) {
      mocks.logs.set(key, [Date.now()]);
      mocks.signOut.mockClear();
      mocks.handler.mockResolvedValueOnce(signedInAs(body));

      const res = await login("203.0.113.10", "admin", PASSWORD);

      expect(res.status).toBe(502);
      expect(await res.json()).toEqual({ error: "Sign-in is unavailable, try again later" });
      expect(res.headers.getSetCookie()).toEqual([]);
      expect(mocks.signOut).toHaveBeenCalledTimes(1);
      expect(mocks.signOut.mock.calls[0][0].headers.get("cookie")).toBe(
        "better-auth.session_token=abc",
      );
      expect(mocks.logs.get(key)).toHaveLength(1);
    }
  });

  it("F20: a password set with spaces through /me signs in only with the spaces", async () => {
    const me = {
      id: userId,
      name: "Admin One",
      username: "admin",
      role: "admin" as const,
      factoryId,
    };
    const body = {
      name: "Admin One",
      username: "admin",
      currentPassword: PASSWORD,
      password: " pw1234 ",
    };
    expect(await updateMe(mocks.db, me, body, undefined)).toMatchObject({
      message: "Account profile updated successfully.",
    });

    expect((await login("203.0.113.9", "admin", "pw1234")).status).toBe(401);
    expect((await login("203.0.113.9", "admin", " pw1234 ")).status).toBe(200);
  });
});

describe("POST /api/logout", () => {
  it("revokes the session through signOut and passes its cookie on", async () => {
    const res = await logout("203.0.113.20", "better-auth.session_token=abc");

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ message: "Logged out successfully" });
    expect(res.headers.getSetCookie()).toEqual([CLEARED_COOKIE]);
    const [init] = mocks.signOut.mock.calls[0];
    expect(init.asResponse).toBe(true);
    expect(init.headers.get("cookie")).toBe("better-auth.session_token=abc");
  });

  it("answers the same 200 when already signed out", async () => {
    mocks.signOut.mockResolvedValueOnce(Response.json({ success: true }));

    const res = await logout("203.0.113.21");

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ message: "Logged out successfully" });
  });

  it("has its own per-address budget: the 31st sign-out is 429", async () => {
    for (let i = 0; i < 30; i++) expect((await logout("203.0.113.22")).status).toBe(200);
    expect((await logout("203.0.113.22")).status).toBe(429);
    expect((await login("203.0.113.22", "admin", PASSWORD)).status).toBe(200);
  });

  it("masks a signOut failure as a 500 without details", async () => {
    mocks.signOut.mockRejectedValueOnce(new Error("D1 exploded: secret detail"));

    const res = await logout("203.0.113.23");

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Internal Server Error" });
  });
});

describe("GET and PATCH /api/users/me", () => {
  const callRoute = (route: unknown, request: Request) =>
    (route as (c: FakeContext) => Promise<unknown>)({
      req: { raw: request, url: request.url },
      json: (body, status = 200) => Response.json(body, { status }),
    });
  const addSession = (id: string) =>
    sqlite
      .prepare(
        `INSERT INTO session (id, expiresAt, token, createdAt, updatedAt, userId)
         VALUES (?, ?, ?, 0, 0, ?)`,
      )
      .run(id, Date.now() + 60_000, `token-${id}`, userId);
  const sessions = () =>
    sqlite
      .prepare(`SELECT id FROM session WHERE userId = ? ORDER BY id`)
      .all(userId)
      .map((r) => r.id);

  beforeEach(() => {
    mocks.sessionUser = {
      id: userId,
      name: "Admin One",
      username: "admin",
      role: "admin",
      factoryId,
    };
    mocks.sessionId = "s2";
  });

  it("GET counts against read_account and answers the account", async () => {
    const res = await callRoute(meRoute.GET, new Request(`${ORIGIN}/api/users/me`));

    expect(res).toMatchObject({ data: { user: { id: userId }, factory: { id: factoryId } } });
    expect(mocks.logs.get(`read_account:${userId}`)).toHaveLength(1);
    expect(mocks.logs.has(`account_update:${userId}`)).toBe(false);
  });

  it("PATCH counts against account_update and keeps the session it came from", async () => {
    for (const id of ["s1", "s2", "s3"]) addSession(id);
    const body = {
      name: "Admin One",
      username: "admin",
      currentPassword: PASSWORD,
      password: "fresh-pw",
    };

    const res = await callRoute(
      meRoute.PATCH,
      new Request(`${ORIGIN}/api/users/me`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
    );

    expect(res).toMatchObject({ message: "Account profile updated successfully." });
    expect(sessions()).toEqual(["s2"]);
    expect(mocks.logs.get(`account_update:${userId}`)).toHaveLength(1);
    expect(mocks.logs.has(`read_account:${userId}`)).toBe(false);
  });
});
