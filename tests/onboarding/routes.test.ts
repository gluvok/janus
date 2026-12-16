// The onboarding panel's routes on the node:sqlite shim, rewritten from the migration's
// tests/create-factory-route.test.ts. Void, the env and the rate-limit Durable Object are mocked;
// withAdminPanel, enforce.ts and the batch stay real.
import { verifyPassword } from "better-auth/crypto";
import type { DatabaseSync } from "node:sqlite";
import type { CloudContext } from "void";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { sha256Hex } from "@/device-ingest/center-auth";
import type { AddedCenters, CreatedFactory } from "@/schemas/onboarding";

import {
  GET as listFactoriesRoute,
  POST as createFactoryRoute,
} from "../../routes/api/quiet-harbor-gate/factories";
import { POST as addCentersRoute } from "../../routes/api/quiet-harbor-gate/factories/centers";
import { POST as verifyRoute } from "../../routes/api/quiet-harbor-gate/verify";
import { asD1, openDb } from "../device-ingest/sqlite-d1";

const PASSWORD = "correct horse";

const state = vi.hoisted(() => ({
  db: undefined as unknown,
  logs: new Map<string, number[]>(),
  calls: [] as string[],
  broken: false,
}));

vi.mock("void", () => ({ defineHandler: <T>(handler: T) => handler }));
vi.mock("void/env", () => ({ env: { ADMIN_PANEL_PASSWORD: "correct horse" } }));
vi.mock("cloudflare:workers", () => ({
  env: {
    get DB() {
      return state.db;
    },
  },
}));

// In-memory stand-in for the Durable Object: one sliding hit log per object name.
vi.mock("../../durable-objects/rate-limit", async () => {
  const { slide } = await import("@/server/rate-limit/window");
  const use = (op: string, name: string) => {
    state.calls.push(`${op} ${name}`);
    if (state.broken) throw new Error("Durable Object unavailable");
  };
  const spend = (name: string, points: number, windowMs: number) => {
    const res = slide(state.logs.get(name) ?? [], Date.now(), points, windowMs);
    state.logs.set(name, res.hits);
    return { ok: res.ok, retryAfterMs: res.retryAfterMs };
  };
  return {
    RateLimit: {
      get: (name: string) => ({
        hit: async (points: number, windowMs: number) => {
          use("hit", name);
          return spend(name, points, windowMs);
        },
        peek: async (points: number, windowMs: number) => {
          use("peek", name);
          const { ok, retryAfterMs } = slide(
            state.logs.get(name) ?? [],
            Date.now(),
            points,
            windowMs,
          );
          return { ok, retryAfterMs };
        },
        fail: async (points: number, windowMs: number) => {
          use("fail", name);
          spend(name, points, windowMs);
        },
        clear: async () => {
          use("clear", name);
          state.logs.delete(name);
        },
      }),
    },
  };
});

const START = Date.UTC(2026, 11, 16);
let sqlite: DatabaseSync;
let ipCounter = 0;
let logged: unknown[][];

/** Just the CloudContext parts the handlers use: the raw request and Hono-style c.json. */
function context(request: Request): CloudContext {
  return {
    req: { raw: request, header: (name: string) => request.headers.get(name) ?? undefined },
    json: (body: unknown, status = 200, headers?: Record<string, string>) =>
      Response.json(body, { status, headers }),
  } as unknown as CloudContext;
}

function request(
  path: "verify" | "factories" | "factories/centers",
  {
    method = "POST",
    password = PASSWORD as string | null,
    body = undefined as unknown,
    ip = `198.51.100.${++ipCounter}`,
  } = {},
): CloudContext {
  const headers = new Headers({ "content-type": "application/json", "CF-Connecting-IP": ip });
  if (password !== null) headers.set("x-admin-password", password);
  return context(
    new Request(`https://janus.example/api/quiet-harbor-gate/${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );
}

const call = (route: (c: CloudContext) => unknown, c: CloudContext) =>
  route(c) as Promise<Response>;
const verify = (options?: Parameters<typeof request>[1]) =>
  call(verifyRoute, request("verify", options));
const listFactories = (options?: Parameters<typeof request>[1]) =>
  call(listFactoriesRoute, request("factories", { ...options, method: "GET" }));
const create = (body: unknown, options?: Parameters<typeof request>[1]) =>
  call(createFactoryRoute, request("factories", { ...options, body }));
const addCenters = (body: unknown, options?: Parameters<typeof request>[1]) =>
  call(addCentersRoute, request("factories/centers", { ...options, body }));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: START });
  sqlite = openDb();
  state.db = asD1(sqlite);
  state.logs.clear();
  state.calls = [];
  state.broken = false;
  logged = [];
  for (const level of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      logged.push(args);
    });
  }
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Every logged argument as text, errors with message, stack and cause. */
function logText(): string {
  const show = (value: unknown): string =>
    value instanceof Error
      ? `${value.message}\n${value.stack ?? ""}\n${show(value.cause)}`
      : typeof value === "string"
        ? value
        : (JSON.stringify(value) ?? String(value));
  return logged.flat().map(show).join("\n");
}

test("verify answers 200 { data: { ok: true } } with no-store on the right password", async () => {
  const res = await verify({ ip: "203.0.113.1" });

  expect(res.status).toBe(200);
  expect(res.headers.get("Cache-Control")).toBe("no-store");
  expect(await res.json()).toEqual({ data: { ok: true } });
  // Limiter first, then the failure peek, then the failures are forgotten.
  expect(state.calls).toEqual([
    "hit admin_panel:203.0.113.1",
    "peek admin_password_fail:203.0.113.1",
    "clear admin_password_fail:203.0.113.1",
  ]);
});

test("a wrong or missing password is 403 Wrong password. and records one failure", async () => {
  for (const password of ["wrong", "", null]) {
    state.calls = [];
    const res = await verify({ password, ip: "203.0.113.2" });

    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "Wrong password." });
    expect(state.calls).toEqual([
      "hit admin_panel:203.0.113.2",
      "peek admin_password_fail:203.0.113.2",
      "fail admin_password_fail:203.0.113.2",
    ]);
  }
  expect(logText()).not.toContain("wrong");
});

test("the 6th wrong password from one address is 429, and then so is the right one", async () => {
  const ip = "203.0.113.3";
  for (let i = 0; i < 5; i++) {
    expect((await verify({ password: `wrong-${i}`, ip })).status).toBe(403);
    // Past the 5-a-minute panel limit, so only the failure limiter can refuse.
    vi.setSystemTime(Date.now() + 61_000);
  }

  const sixth = await verify({ password: "wrong-5", ip });
  expect(sixth.status).toBe(429);
  expect(sixth.headers.get("Retry-After")).toMatch(/^\d+$/);
  expect(state.calls.at(-1)).toBe(`peek admin_password_fail:${ip}`);

  expect((await verify({ ip })).status).toBe(429);
  // Another address is not blocked.
  expect((await verify({ ip: "203.0.113.4" })).status).toBe(200);
});

test("the 6th request in a minute from one address is 429 before the password is read", async () => {
  const ip = "203.0.113.5";
  for (let i = 0; i < 5; i++) expect((await verify({ ip })).status).toBe(200);

  state.calls = [];
  const res = await verify({ ip });

  expect(res.status).toBe(429);
  expect(state.calls).toEqual([`hit admin_panel:${ip}`]);
});

test("a throwing Durable Object is 429 and the handler never runs", async () => {
  state.broken = true;

  const verified = await verify();
  const created = await create({ name: "Acme", centers: 1 });

  expect(verified.status).toBe(429);
  expect(created.status).toBe(429);
  expect(sqlite.prepare("SELECT count(*) AS n FROM factories").get()).toEqual({ n: 0 });
});

test("a wrong password never reaches the factories handler", async () => {
  const res = await create({ name: "Acme", centers: 1 }, { password: "wrong" });

  expect(res.status).toBe(403);
  expect(sqlite.prepare("SELECT count(*) AS n FROM factories").get()).toEqual({ n: 0 });
});

test("POST factories answers 201 no-store with the raw keys and password, stored only as hashes", async () => {
  const res = await create({ name: "  Acme Sugar ", centers: 2 });

  expect(res.status).toBe(201);
  expect(res.headers.get("Cache-Control")).toBe("no-store");
  const body = (await res.json()) as { data: CreatedFactory; message: string };
  expect(body.message).toBe('Factory "Acme Sugar" created with 2 center(s).');
  const { factory, api_key: apiKey, admin, centers } = body.data;
  expect(factory).toEqual({
    id: (sqlite.prepare("SELECT id FROM factories").get() as { id: number }).id,
    name: "Acme Sugar",
  });
  expect(apiKey).toMatch(/^[0-9a-f]{64}$/);
  expect(sqlite.prepare("SELECT api_key_hash FROM factories WHERE id = ?").get(factory.id)).toEqual(
    { api_key_hash: await sha256Hex(apiKey) },
  );
  expect(admin.username).toBe("acme_sugar_admin");

  const { password } = sqlite.prepare("SELECT password FROM account").get() as { password: string };
  expect(await verifyPassword({ hash: password, password: admin.password })).toBe(true);
  const hashes = sqlite.prepare("SELECT api_key_hash FROM centers ORDER BY id").all();
  expect(hashes).toEqual(
    await Promise.all(centers.map(async (c) => ({ api_key_hash: await sha256Hex(c.api_key) }))),
  );

  // Nothing secret reaches a log.
  const logs = logText();
  for (const secret of [apiKey, admin.password, PASSWORD, ...centers.map((c) => c.api_key)]) {
    expect(logs).not.toContain(secret);
  }
});

test("a taken username is 409 with the migration's text", async () => {
  expect((await create({ name: "Acme", centers: 1 })).status).toBe(201);

  const res = await create({ name: "acme", centers: 1 });

  expect(res.status).toBe(409);
  expect(await res.json()).toEqual({
    error: 'The username "acme_admin" is already taken. Use a different factory name.',
  });
});

test("an invalid body is 400 with the schema's message and writes nothing", async () => {
  const res = await create({ name: "Acme", centers: 51 });

  expect(res.status).toBe(400);
  expect(await res.json()).toEqual({ error: "A factory can start with at most 50 centers" });
  expect((await create({ name: "Acme", centers: 1, extra: true })).status).toBe(400);
  expect(sqlite.prepare("SELECT count(*) AS n FROM factories").get()).toEqual({ n: 0 });
});

test("any other database error is a masked 500 whose log holds no key or password", async () => {
  // Every random byte is 0, so both center keys collide on the unique api_key_hash.
  vi.spyOn(crypto, "getRandomValues").mockImplementation((array) => array);
  const zeroKey = "0".repeat(64);

  const res = await create({ name: "Acme", centers: 2 });

  expect(res.status).toBe(500);
  expect(await res.json()).toEqual({ error: "Internal Server Error" });
  expect(logged.length).toBeGreaterThan(0);
  const logs = logText();
  expect(logs).not.toContain(zeroKey);
  expect(logs).not.toContain(await sha256Hex(zeroKey));
  expect(logs).not.toContain(PASSWORD);
  // The all-zero admin password: 12 zero bytes as base64url.
  expect(logs).not.toContain("A".repeat(16));
});

test("GET factories lists every factory with center_count and requires the password", async () => {
  expect((await listFactories({ password: "wrong" })).status).toBe(403);
  await create({ name: "Beta", centers: 1 });
  await create({ name: "Alpha", centers: 2 });

  const res = await listFactories();

  expect(res.status).toBe(200);
  expect(res.headers.get("Cache-Control")).toBe("no-store");
  expect(await res.json()).toEqual({
    data: [
      { id: 2, name: "Alpha", center_count: 2 },
      { id: 1, name: "Beta", center_count: 1 },
    ],
  });
});

test("POST factories/centers adds numbered centers, answers 201 no-store, and checks auth/input", async () => {
  const created = await create({ name: "Acme", centers: 2 });
  const { factory } = ((await created.json()) as { data: CreatedFactory }).data;

  expect(
    (await addCenters({ factory_id: factory.id, centers: 1 }, { password: "wrong" })).status,
  ).toBe(403);
  expect((await addCenters({ factory_id: factory.id, centers: 0 })).status).toBe(400);
  expect((await addCenters({ factory_id: 999, centers: 1 })).status).toBe(404);

  const res = await addCenters({ factory_id: factory.id, centers: 2 });
  expect(res.status).toBe(201);
  expect(res.headers.get("Cache-Control")).toBe("no-store");
  const body = (await res.json()) as { data: AddedCenters; message: string };
  expect(body.message).toBe('Added 2 center(s) to "Acme".');
  expect(body.data.factory).toEqual({ id: factory.id, name: "Acme" });
  expect(body.data.centers.map((c) => c.name)).toEqual(["Center 3 of Acme", "Center 4 of Acme"]);

  const logs = logText();
  for (const center of body.data.centers) expect(logs).not.toContain(center.api_key);
});
