import { verifyPassword } from "better-auth/crypto";
import fc from "fast-check";
import type { DatabaseSync } from "node:sqlite";
import type { CloudContext } from "void";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { createUser, deleteUsers, updateUser } from "@/server/users/admin-users";

import { asD1, openDb } from "../device-ingest/sqlite-d1";
import { STAFF, type StaffKey, seedStaff, seedTenants } from "../server/seed-db";

const auth = vi.hoisted(() => ({ user: null as Record<string, unknown> | null }));

vi.mock("void/auth", () => ({
  requireAuth: () => {
    if (!auth.user) throw Object.assign(new Error("Unauthorized"), { status: 401 });
    return auth.user;
  },
}));

// The rate-limit Durable Object always allows; enforce.ts stays real.
vi.mock("../../durable-objects/rate-limit", () => ({
  RateLimit: { get: () => ({ hit: async () => ({ ok: true, retryAfterMs: 0 }) }) },
}));

let sqlite: DatabaseSync;
let db: D1Database;
let factories: { one: number; two: number };

function signIn(key: StaffKey) {
  const { id, role, factory } = STAFF[key];
  auth.user = { id, name: key, username: `staff.${key}`, role, factoryId: factories[factory] };
}

/** A JSON response body; tests read the fields they assert on. */
// oxlint-disable-next-line typescript/no-explicit-any -- response shapes vary per assertion
type Body = Record<string, any>;

const call = async (
  handler: (db: D1Database) => (c: CloudContext) => Promise<unknown>,
  method: string,
  body: unknown,
) => {
  const raw = new Request("http://localhost/api/users", {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const out = await handler(db)({ req: { raw } } as unknown as CloudContext);
  if (out instanceof Response) return { status: out.status, body: (await out.json()) as Body };
  return { status: 200, body: out as Body };
};

/** Every row of the user, account and session tables, to prove a refused write changed none. */
const snapshot = () =>
  ["user", "account", "session"].map((table) =>
    sqlite.prepare(`SELECT * FROM "${table}" ORDER BY id`).all(),
  );
const userRow = (id: string) =>
  sqlite
    .prepare(`SELECT role, factoryId, updatedAt, typeof(updatedAt) AS t FROM "user" WHERE id = ?`)
    .get(id);
const sessions = (id: string) =>
  sqlite.prepare("SELECT count(*) AS n FROM session WHERE userId = ?").get(id)?.n;

beforeEach(() => {
  sqlite = openDb();
  db = asD1(sqlite);
  const tenants = seedTenants(sqlite);
  seedStaff(sqlite, tenants);
  factories = tenants.factories;
  signIn("admin");
});

describe("POST", () => {
  const input = {
    name: "New Person",
    role: "operator",
    username: "New.Person",
    password: " pw12 x",
  };

  test("creates a user and credential in the session factory, answering 201", async () => {
    const res = await call(createUser, "POST", input);

    expect(res.status).toBe(201);
    expect(res.body.message).toBe("Staff user created successfully.");
    expect(res.body.data).toMatchObject({
      username: "new.person",
      name: "New Person",
      role: "operator",
      factory_id: factories.one,
    });
    expect(res.body.data.created_at).toMatch(/^\d{4}-\d\d-\d\dT.*Z$/);
    const row = sqlite
      .prepare(
        `SELECT u.factoryId, a.password FROM "user" u JOIN account a ON a.userId = u.id WHERE u.id = ?`,
      )
      .get(res.body.data.id);
    expect(row?.factoryId).toBe(factories.one);
    expect(await verifyPassword({ hash: String(row?.password), password: " pw12 x" })).toBe(true);
    expect(JSON.stringify(res.body)).not.toContain(String(row?.password));
  });

  test("a taken username gives 409 with the migration text and adds no row", async () => {
    const before = snapshot();
    const res = await call(createUser, "POST", { ...input, username: "staff.manager" });

    expect(res).toEqual({
      status: 409,
      body: { error: 'Username "staff.manager" is already taken.' },
    });
    expect(snapshot()).toEqual(before);
  });

  test("factoryId never comes from the body; non-admins are refused", async () => {
    const before = snapshot();
    expect((await call(createUser, "POST", { ...input, factory_id: factories.two })).status).toBe(
      400,
    );
    expect((await call(createUser, "POST", { ...input, factoryId: factories.two })).status).toBe(
      400,
    );
    signIn("manager");
    expect(await call(createUser, "POST", input)).toEqual({
      status: 403,
      body: { error: "Forbidden" },
    });
    expect(snapshot()).toEqual(before);
  });
});

describe("PATCH", () => {
  const edit = (key: StaffKey, extra: Record<string, unknown> = {}) => ({
    id: STAFF[key].id,
    name: `Staff ${key}`,
    role: STAFF[key].role,
    username: `staff.${key.toLowerCase()}`,
    password: "",
    ...extra,
  });

  test("self gives 403 and changes nothing", async () => {
    const before = snapshot();
    expect(await call(updateUser, "PATCH", edit("admin", { name: "Renamed" }))).toEqual({
      status: 403,
      body: { error: "Edit your own account from the account dialog." },
    });
    expect(snapshot()).toEqual(before);
  });

  test("another factory's user gives 404 and changes nothing", async () => {
    const before = snapshot();
    expect(await call(updateUser, "PATCH", edit("foreignOperator", { role: "manager" }))).toEqual({
      status: 404,
      body: { error: "User not found or has been deleted." },
    });
    expect(snapshot()).toEqual(before);
  });

  test("another admin gives 403 and changes nothing", async () => {
    const before = snapshot();
    expect(await call(updateUser, "PATCH", edit("otherAdmin", { role: "operator" }))).toEqual({
      status: 403,
      body: { error: "Administrators cannot edit another administrator." },
    });
    expect(snapshot()).toEqual(before);
  });

  test("a role change deletes the target's sessions and keeps updatedAt an integer (A7, F19)", async () => {
    const res = await call(updateUser, "PATCH", edit("operator", { role: "manager" }));

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      message: "Account updated successfully.",
      data: { id: STAFF.operator.id, role: "manager", factory_id: factories.one },
    });
    expect(sessions(STAFF.operator.id)).toBe(0);
    expect(sessions(STAFF.manager.id)).toBe(1);
    expect(userRow(STAFF.operator.id)).toMatchObject({ role: "manager", t: "integer" });
    expect(new Date(res.body.data.updated_at).getTime()).toBe(
      userRow(STAFF.operator.id)?.updatedAt,
    );
  });

  test("a name-only change keeps sessions; a new password replaces the hash and revokes them", async () => {
    await call(updateUser, "PATCH", edit("operator", { name: "Only Name" }));
    expect(sessions(STAFF.operator.id)).toBe(1);

    expect(
      (await call(updateUser, "PATCH", edit("operator", { password: "fresh-pass" }))).status,
    ).toBe(200);
    const { password } =
      sqlite.prepare("SELECT password FROM account WHERE userId = ?").get(STAFF.operator.id) ?? {};
    expect(await verifyPassword({ hash: String(password), password: "fresh-pass" })).toBe(true);
    expect(sessions(STAFF.operator.id)).toBe(0);
  });

  test("a username-only change revokes the target's sessions (A7)", async () => {
    const res = await call(updateUser, "PATCH", edit("operator", { username: "staff.renamed" }));

    expect(res).toMatchObject({ status: 200, body: { data: { username: "staff.renamed" } } });
    expect(sessions(STAFF.operator.id)).toBe(0);
    expect(sessions(STAFF.manager.id)).toBe(1);
  });

  test("a taken username gives 409 and changes nothing", async () => {
    const before = snapshot();
    expect(
      await call(updateUser, "PATCH", edit("operator", { username: "staff.manager" })),
    ).toEqual({
      status: 409,
      body: { error: 'Username "staff.manager" is already taken.' },
    });
    expect(snapshot()).toEqual(before);
  });
});

describe("DELETE", () => {
  const ids = (...keys: StaffKey[]) => ({ ids: keys.map((key) => STAFF[key].id) });
  const userCount = () => sqlite.prepare(`SELECT count(*) AS n FROM "user"`).get()?.n;

  test("self gives 400; an admin target gives 403; nothing is deleted", async () => {
    const before = snapshot();
    expect(await call(deleteUsers, "DELETE", ids("operator", "admin"))).toEqual({
      status: 400,
      body: { error: "You cannot delete your own account." },
    });
    expect(await call(deleteUsers, "DELETE", ids("operator", "otherAdmin"))).toEqual({
      status: 403,
      body: { error: "Administrators cannot delete another administrator." },
    });
    expect(snapshot()).toEqual(before);
  });

  test("a user with linked records gives 409 (FK) and the batch deletes nothing", async () => {
    const before = snapshot();
    expect(await call(deleteUsers, "DELETE", ids("operator", "linked"))).toEqual({
      status: 409,
      body: {
        error:
          "Cannot delete user account(s) that have created manual entries, changelog records or support requests.",
      },
    });
    expect(snapshot()).toEqual(before);
  });

  test("only another factory's ids give 404 and leave its users", async () => {
    const before = snapshot();
    expect(await call(deleteUsers, "DELETE", ids("foreignOperator", "foreignAdmin"))).toEqual({
      status: 404,
      body: { error: "No users found matching the specified ID(s)." },
    });
    expect(snapshot()).toEqual(before);
  });

  test("100 ids succeed and delete only this factory's matches; 101 give 400", async () => {
    const filler = Array.from(
      { length: 97 },
      (_, i) => `10000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
    );
    const body = { ids: [...ids("operator", "manager", "foreignOperator").ids, ...filler] };
    expect(body.ids).toHaveLength(100);

    expect(await call(deleteUsers, "DELETE", body)).toEqual({
      status: 200,
      body: { success: true, message: "Successfully deleted 2 accounts." },
    });
    expect(userRow(STAFF.operator.id)).toBeUndefined();
    expect(userRow(STAFF.foreignOperator.id)).toBeDefined();
    expect(sessions(STAFF.operator.id)).toBe(0);

    const n = userCount();
    const tooMany = {
      ids: [STAFF.manager.id, ...filler, ...filler.map((id) => id.replace("1000", "2000"))].slice(
        0,
        101,
      ),
    };
    expect(tooMany.ids).toHaveLength(101);
    expect(await call(deleteUsers, "DELETE", tooMany)).toEqual({
      status: 400,
      body: { error: "At most 100 users can be deleted at once" },
    });
    expect(userCount()).toBe(n);
  });

  test("N counts deleted users only, not their cascaded sessions and accounts", async () => {
    // Two extra sessions each, so users (2) and cascaded rows (2 accounts + 6 sessions) differ.
    for (const id of [STAFF.operator.id, STAFF.manager.id]) {
      for (const n of [1, 2]) {
        sqlite
          .prepare(
            `INSERT INTO session (id, expiresAt, token, createdAt, updatedAt, userId)
             VALUES (?1, 0, ?1, 0, 0, ?2)`,
          )
          .run(`extra-${n}-${id}`, id);
      }
    }
    expect(await call(deleteUsers, "DELETE", ids("operator", "manager"))).toEqual({
      status: 200,
      body: { success: true, message: "Successfully deleted 2 accounts." },
    });
    for (const table of ["session", "account"]) {
      const left = sqlite
        .prepare(`SELECT count(*) AS n FROM ${table} WHERE userId IN (?, ?)`)
        .get(STAFF.operator.id, STAFF.manager.id);
      expect(left?.n, table).toBe(0);
    }
  });

  test("one account is singular", async () => {
    expect(await call(deleteUsers, "DELETE", ids("manager"))).toEqual({
      status: 200,
      body: { success: true, message: "Successfully deleted 1 account." },
    });
  });

  test("property: a delete never removes an admin or another factory's user", async () => {
    const deletable = [
      "manager",
      "operator",
      "otherAdmin",
      "foreignAdmin",
      "foreignOperator",
      "linked",
    ] as const;
    await fc.assert(
      fc.asyncProperty(fc.subarray([...deletable], { minLength: 1 }), async (keys) => {
        sqlite = openDb();
        db = asD1(sqlite);
        const tenants = seedTenants(sqlite);
        seedStaff(sqlite, tenants);
        factories = tenants.factories;
        signIn("admin");

        await call(deleteUsers, "DELETE", ids(...keys));

        for (const [key, { id, role, factory }] of Object.entries(STAFF)) {
          if (role === "admin" || factory === "two") expect(userRow(id), key).toBeDefined();
        }
      }),
      { numRuns: 40 },
    );
  });
});

describe("races and unknown failures", () => {
  /** The D1 shim, with `before` run on the database just before each write reaches it. */
  const racing = (before: () => void): D1Database => {
    const base = asD1(sqlite);
    return {
      prepare: (sql: string) => {
        const stmt = base.prepare(sql);
        if (!sql.trimStart().startsWith("DELETE")) return stmt;
        return {
          bind: (...args: unknown[]) => ({
            ...stmt.bind(...args),
            run: () => (before(), stmt.bind(...args).run()),
            all: () => (before(), stmt.bind(...args).all()),
          }),
        };
      },
      batch: (statements: D1PreparedStatement[]) => (before(), base.batch(statements)),
    } as unknown as D1Database;
  };
  const failing = (): D1Database =>
    racing(() => {
      throw new Error("disk I/O error near secret-value", { cause: new Error("inner") });
    });

  test("PATCH: a target promoted between the read and the write gives 404 and no change", async () => {
    const promote = () =>
      sqlite.prepare(`UPDATE "user" SET role = 'admin' WHERE id = ?`).run(STAFF.operator.id);
    const res = await call(() => updateUser(racing(promote)), "PATCH", {
      id: STAFF.operator.id,
      name: "Renamed",
      role: "manager",
      username: "staff.operator",
      password: "",
    });
    expect(res).toEqual({ status: 404, body: { error: "User not found or has been deleted." } });
    expect(userRow(STAFF.operator.id)).toMatchObject({ role: "admin" });
    expect(sessions(STAFF.operator.id)).toBe(1);
  });

  test("DELETE: a target promoted after the admin check survives and gives 404", async () => {
    const promote = () =>
      sqlite.prepare(`UPDATE "user" SET role = 'admin' WHERE id = ?`).run(STAFF.operator.id);
    const res = await call(() => deleteUsers(racing(promote)), "DELETE", {
      ids: [STAFF.operator.id],
    });
    expect(res).toEqual({
      status: 404,
      body: { error: "No users found matching the specified ID(s)." },
    });
    expect(userRow(STAFF.operator.id)).toMatchObject({ role: "admin" });
    expect(sessions(STAFF.operator.id)).toBe(1);
  });

  test("unknown database errors are a masked 500 on every write", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const before = snapshot();
    const db = failing();
    const results = [
      await call(() => createUser(db), "POST", {
        name: "Abc",
        role: "operator",
        username: "abc",
        password: "secret",
      }),
      await call(() => updateUser(db), "PATCH", {
        id: STAFF.operator.id,
        name: "Abc",
        role: "operator",
        username: "abc",
        password: "",
      }),
      await call(() => deleteUsers(db), "DELETE", { ids: [STAFF.operator.id] }),
    ];
    for (const res of results) {
      expect(res).toEqual({ status: 500, body: { error: "Internal Server Error" } });
    }
    expect(snapshot()).toEqual(before);
  });
});
