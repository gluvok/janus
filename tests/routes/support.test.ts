import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { openListDb } from "../list/drizzle-d1";
import { seedTenants } from "../server/seed-db";

const state = vi.hoisted(() => ({
  db: null as unknown,
  user: null as Record<string, unknown> | null,
  logs: new Map<string, number[]>(),
  hits: [] as string[],
}));

vi.mock("void", () => ({ defineHandler: (handler: unknown) => handler }));
vi.mock("void/auth", () => ({
  requireAuth: () => {
    if (!state.user) throw Object.assign(new Error("Unauthorized"), { status: 401 });
    return state.user;
  },
}));
vi.mock("void/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("void/db")>()),
  get db() {
    return state.db;
  },
}));
vi.mock("../../durable-objects/rate-limit", async () => {
  const { slide } = await import("@/server/rate-limit/window");
  return {
    RateLimit: {
      get: (name: string) => ({
        hit: async (points: number, windowMs: number) => {
          state.hits.push(name);
          const res = slide(state.logs.get(name) ?? [], Date.now(), points, windowMs);
          state.logs.set(name, res.hits);
          return { ok: res.ok, retryAfterMs: res.retryAfterMs };
        },
      }),
    },
  };
});

const { POST } = await import("../../routes/api/support");

const operator = {
  id: "operator-1",
  name: "User operator-1",
  username: "operator-1",
  role: "operator",
  factoryId: 1,
};

type Sqlite = ReturnType<typeof openListDb>["sqlite"];
let sqlite: Sqlite;

const context = (request: Request) =>
  ({
    req: { raw: request, url: request.url },
    json: (body: unknown, status = 200) => Response.json(body, { status }),
  }) as never;

const send = (body: unknown, contentType = "application/json") =>
  POST(
    context(
      new Request("http://localhost/api/support", {
        method: "POST",
        headers: { "content-type": contentType },
        body: typeof body === "string" ? body : JSON.stringify(body),
      }),
    ),
  ) as Promise<Response>;

const rows = () =>
  sqlite.prepare("SELECT id, created_by, message FROM support_requests ORDER BY id").all();

beforeEach(() => {
  const opened = openListDb();
  sqlite = opened.sqlite;
  seedTenants(sqlite);
  state.db = opened.db;
  state.user = operator;
  state.logs = new Map();
  state.hits = [];
});

afterEach(() => {
  vi.restoreAllMocks();
});

test("a message is stored for the signed-in user and answers 201 with the new id", async () => {
  const res = await send({ message: "  The scale shows nothing.  " });

  expect(res.status).toBe(201);
  expect(await res.json()).toEqual({ data: { id: 1 }, message: "Support request submitted." });
  expect(rows()).toEqual([
    { id: 1, created_by: "operator-1", message: "The scale shows nothing." },
  ]);
  expect(state.hits).toEqual(["support:operator-1"]);
});

test("every role may write to support, and created_by comes from the session, not the body", async () => {
  state.user = { ...operator, id: "admin-1", role: "admin" };

  const res = await send({ message: "Need a hand." });
  expect(res.status).toBe(201);

  const forged = await send({ message: "Hi", created_by: "manager-1" });
  expect(forged.status).toBe(400);
  expect(rows().map((row) => row.created_by)).toEqual(["admin-1"]);
});

test.each([
  ["an empty message", { message: "" }, "Please describe your issue."],
  ["a blank message", { message: "   " }, "Please describe your issue."],
  [
    "a message over 2000 characters",
    { message: "x".repeat(2001) },
    "Message must not exceed 2000 characters.",
  ],
  ["a missing message", {}, "Invalid input: expected string, received undefined"],
])("%s is a 400 and stores nothing", async (_name, body, error) => {
  const res = await send(body);

  expect(res.status).toBe(400);
  expect(await res.json()).toEqual({ error });
  expect(rows()).toEqual([]);
});

test("a 2000-character message is accepted", async () => {
  expect((await send({ message: "x".repeat(2000) })).status).toBe(201);
});

test("a body that is not JSON, or not declared as JSON, is a 400", async () => {
  expect((await send("{not json")).status).toBe(400);
  expect((await send(JSON.stringify({ message: "hi" }), "text/plain")).status).toBe(400);
  expect(rows()).toEqual([]);
});

test("no session is a 401 before anything is stored or counted", async () => {
  state.user = null;

  const res = await send({ message: "hello there" });

  expect(res.status).toBe(401);
  expect(await res.json()).toEqual({ error: "Unauthorized" });
  expect(state.hits).toEqual([]);
  expect(rows()).toEqual([]);
});

test("the sixth message in an hour is a 429", async () => {
  for (let i = 0; i < 5; i++) expect((await send({ message: `message ${i}` })).status).toBe(201);

  const res = await send({ message: "one too many" });

  expect(res.status).toBe(429);
  expect(res.headers.get("retry-after")).toMatch(/^\d+$/);
  expect(rows()).toHaveLength(5);
});

test("a failing insert answers 500 without the database error", async () => {
  sqlite.exec("DROP TABLE support_requests");
  const log = vi.spyOn(console, "error").mockImplementation(() => {});

  const res = await send({ message: "will not land" });

  expect(res.status).toBe(500);
  const body = await res.text();
  expect(JSON.parse(body)).toEqual({ error: "Internal Server Error" });
  expect(body).not.toContain("support_requests");
  expect(log).toHaveBeenCalled();
});

test("a created_by that is not a user is refused by the foreign key", async () => {
  state.user = { ...operator, id: "ghost" };
  vi.spyOn(console, "error").mockImplementation(() => {});

  const res = await send({ message: "from nobody" });

  expect(res.status).toBe(500);
  expect(rows()).toEqual([]);
});
