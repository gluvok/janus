import { verifyPassword } from "better-auth/crypto";
import type { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { SessionUser } from "@/server/http/with-user";
import { getMe, readAccount, updateMe } from "@/server/users/me";
import { insertStaffStatements, staffRows, type StaffRole } from "@/server/users/staff-account";

import { asD1, openDb } from "../device-ingest/sqlite-d1";

// In-memory stand-in for the rate-limit Durable Object; enforce.ts stays real.
const stub = vi.hoisted(() => ({ logs: new Map<string, number[]>(), broken: false }));

vi.mock("../../durable-objects/rate-limit", async () => {
  const { slide } = await import("@/server/rate-limit/window");
  const check = () => {
    if (stub.broken) throw new Error("Durable Object unreachable");
  };
  const look = (name: string, points: number, windowMs: number) =>
    slide(stub.logs.get(name) ?? [], Date.now(), points, windowMs);
  return {
    RateLimit: {
      get: (name: string) => ({
        peek: async (points: number, windowMs: number) => {
          check();
          const { ok, retryAfterMs } = look(name, points, windowMs);
          return { ok, retryAfterMs };
        },
        fail: async (points: number, windowMs: number) => {
          check();
          stub.logs.set(name, look(name, points, windowMs).hits);
        },
        clear: async () => {
          check();
          stub.logs.delete(name);
        },
      }),
    },
  };
});

const PASSWORD = "secret-1";
const HEX = (digit: string) => digit.repeat(64);

let sqlite: DatabaseSync;
let db: D1Database;
let factoryOne: number;
let factoryTwo: number;

async function addUser(username: string, role: StaffRole, factoryId: number): Promise<SessionUser> {
  const rows = await staffRows([
    { username, name: `${username} name`, role, factoryId, password: PASSWORD },
  ]);
  await db.batch(insertStaffStatements(db, rows));
  return { id: rows.user[0].id, name: `${username} name`, username, role, factoryId };
}

function addSession(userId: string, id: string): void {
  sqlite
    .prepare(
      `INSERT INTO session (id, expiresAt, token, createdAt, updatedAt, userId) VALUES (?, ?, ?, 0, 0, ?)`,
    )
    .run(id, Date.now() + 60_000, `token-${id}`, userId);
}

const sessionsOf = (userId: string) =>
  sqlite
    .prepare(`SELECT id FROM session WHERE userId = ? ORDER BY id`)
    .all(userId)
    .map((r) => r.id);
const hashOf = (userId: string) =>
  String(sqlite.prepare(`SELECT password FROM account WHERE userId = ?`).get(userId)?.password);
/** Every row of the three tables a self-update can write. */
const tables = () => ({
  user: sqlite.prepare(`SELECT * FROM "user" ORDER BY id`).all(),
  account: sqlite.prepare(`SELECT * FROM account ORDER BY id`).all(),
  session: sqlite.prepare(`SELECT * FROM session ORDER BY id`).all(),
});
const userRow = (userId: string) =>
  sqlite.prepare(`SELECT name, username, displayUsername FROM "user" WHERE id = ?`).get(userId);

const statusOf = async (p: Promise<unknown>) => {
  const res = await p;
  return res instanceof Response ? res.status : 200;
};
const errorOf = (p: Promise<unknown>) =>
  p.then(
    () => null,
    (err: unknown) => ({
      status: (err as { status?: number }).status,
      message: (err as Error).message,
    }),
  );

beforeEach(() => {
  sqlite = openDb();
  db = asD1(sqlite);
  const insertFactory = sqlite.prepare(
    "INSERT INTO factories (name, receipt_images_per_row, api_key_hash) VALUES (?, ?, ?)",
  );
  factoryOne = Number(insertFactory.run("Factory One", 1, HEX("1")).lastInsertRowid);
  factoryTwo = Number(insertFactory.run("Factory Two", 2, HEX("2")).lastInsertRowid);
  stub.logs.clear();
  stub.broken = false;
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => vi.restoreAllMocks());

describe("readAccount and getMe", () => {
  it("answers the user and their own factory", async () => {
    const op = await addUser("asha", "operator", factoryTwo);
    // Better Auth keeps the user's timestamps in ms (F19); the answer gives them as ISO strings.
    sqlite
      .prepare(`UPDATE "user" SET createdAt = ?, updatedAt = ? WHERE id = ?`)
      .run(1767225600000, 1772368200000, op.id);

    const { data } = await getMe(db, op);

    expect(data.user).toEqual({
      id: op.id,
      name: "asha name",
      username: "asha",
      role: "operator",
      factoryId: factoryTwo,
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-03-01T12:30:00.000Z",
    });
    expect(data.factory).toMatchObject({
      id: factoryTwo,
      name: "Factory Two",
      receipt_images_per_row: 2,
    });
    expect(Object.keys(data.factory).sort()).toEqual([
      "created_at",
      "id",
      "name",
      "receipt_images_per_row",
      "updated_at",
    ]);
  });

  it("is null for an unknown user, and getMe refuses a session from another factory", async () => {
    const op = await addUser("asha", "operator", factoryOne);

    expect(await readAccount(db, crypto.randomUUID())).toBeNull();
    expect(await errorOf(getMe(db, { ...op, factoryId: factoryTwo }))).toEqual({
      status: 404,
      message: "User not found.",
    });
  });
});

describe("updateMe", () => {
  it("changes the name without a current password and keeps every session", async () => {
    const op = await addUser("asha", "operator", factoryOne);
    addSession(op.id, "s1");
    addSession(op.id, "s2");

    const res = await updateMe(db, op, { name: "Asha Rao", username: "asha" }, "s1");

    expect(res).toEqual({
      data: { ...op, name: "Asha Rao" },
      message: "Account profile updated successfully.",
    });
    expect(userRow(op.id)).toMatchObject({ name: "Asha Rao", username: "asha" });
    expect(sessionsOf(op.id)).toEqual(["s1", "s2"]);
  });

  it("rejects a new password without the current one, first issue only", async () => {
    const op = await addUser("asha", "operator", factoryOne);
    const body = { name: "asha name", username: "asha", password: "newpass1" };

    expect(await errorOf(updateMe(db, op, body, "s1"))).toEqual({
      status: 400,
      message: "Enter your current password to set a new one.",
    });
  });

  it("answers 400 to a wrong current password, records it, and changes nothing", async () => {
    const op = await addUser("asha", "operator", factoryOne);
    const before = hashOf(op.id);
    const body = {
      name: "x name",
      username: "asha",
      currentPassword: "wrong-1",
      password: "newpass1",
    };

    expect(await errorOf(updateMe(db, op, body, "s1"))).toEqual({
      status: 400,
      message: "Current password is incorrect.",
    });
    expect(stub.logs.get(`account_password_fail:${op.id}`)).toHaveLength(1);
    expect(hashOf(op.id)).toBe(before);
    expect(userRow(op.id)).toMatchObject({ name: "asha name" });
  });

  it("locks credential changes after five wrong current passwords, even for the right one", async () => {
    const op = await addUser("asha", "operator", factoryOne);
    const wrong = {
      name: "asha name",
      username: "asha",
      currentPassword: "wrong-1",
      password: "newpass1",
    };

    for (let i = 0; i < 5; i++)
      expect((await errorOf(updateMe(db, op, wrong, "s1")))?.status).toBe(400);

    const right = { ...wrong, currentPassword: PASSWORD };
    expect(await statusOf(updateMe(db, op, right, "s1"))).toBe(429);
    expect(await verifyPassword({ hash: hashOf(op.id), password: PASSWORD })).toBe(true);
  });

  it("clears recorded failures once the current password is right", async () => {
    const op = await addUser("asha", "operator", factoryOne);
    const wrong = {
      name: "asha name",
      username: "asha",
      currentPassword: "wrong-1",
      password: "newpass1",
    };
    await errorOf(updateMe(db, op, wrong, "s1"));

    await updateMe(db, op, { ...wrong, currentPassword: PASSWORD }, "s1");

    expect(stub.logs.has(`account_password_fail:${op.id}`)).toBe(false);
  });

  it("fails closed: an unreachable limiter answers 429 and changes nothing", async () => {
    const op = await addUser("asha", "operator", factoryOne);
    const before = hashOf(op.id);
    stub.broken = true;

    const body = {
      name: "asha name",
      username: "asha",
      currentPassword: PASSWORD,
      password: "newpass1",
    };
    expect(await statusOf(updateMe(db, op, body, "s1"))).toBe(429);
    expect(hashOf(op.id)).toBe(before);
  });

  it("checks the current password when only the username changes: wrong one is 400", async () => {
    const op = await addUser("asha", "operator", factoryOne);
    addSession(op.id, "s1");
    addSession(op.id, "s2");
    const before = tables();

    const body = { name: "asha name", username: "asha.rao", currentPassword: "wrong-1" };
    expect(await errorOf(updateMe(db, op, body, "s1"))).toEqual({
      status: 400,
      message: "Current password is incorrect.",
    });
    expect(stub.logs.get(`account_password_fail:${op.id}`)).toHaveLength(1);
    expect(tables()).toEqual(before);
  });

  it("fails closed on a username-only change: an unreachable limiter answers 429", async () => {
    const op = await addUser("asha", "operator", factoryOne);
    addSession(op.id, "s1");
    addSession(op.id, "s2");
    const before = tables();
    stub.broken = true;

    const body = { name: "asha name", username: "asha.rao", currentPassword: PASSWORD };
    expect(await statusOf(updateMe(db, op, body, "s1"))).toBe(429);
    expect(tables()).toEqual(before);
  });

  it("keeps the current session and deletes the others on a password change", async () => {
    const op = await addUser("asha", "operator", factoryOne);
    const other = await addUser("ravi", "operator", factoryOne);
    addSession(op.id, "s1");
    addSession(op.id, "s2");
    addSession(op.id, "s3");
    addSession(other.id, "o1");

    const body = {
      name: "asha name",
      username: "asha",
      currentPassword: PASSWORD,
      password: "newpass1",
    };
    expect(await statusOf(updateMe(db, op, body, "s2"))).toBe(200);

    expect(sessionsOf(op.id)).toEqual(["s2"]);
    expect(sessionsOf(other.id)).toEqual(["o1"]);
    expect(await verifyPassword({ hash: hashOf(op.id), password: "newpass1" })).toBe(true);
  });

  it("changes the username with the current password, deleting other sessions", async () => {
    const op = await addUser("asha", "operator", factoryOne);
    addSession(op.id, "s1");
    addSession(op.id, "s2");

    const body = { name: "asha name", username: "Asha.Rao", currentPassword: PASSWORD };
    const res = await updateMe(db, op, body, "s1");

    expect(res).toMatchObject({ data: { username: "asha.rao" } });
    expect(userRow(op.id)).toMatchObject({ username: "asha.rao", displayUsername: "asha.rao" });
    expect(sessionsOf(op.id)).toEqual(["s1"]);
  });

  it("answers 409 when the new username is taken, and changes nothing", async () => {
    const op = await addUser("asha", "operator", factoryOne);
    await addUser("ravi", "manager", factoryTwo);
    const before = hashOf(op.id);

    const body = {
      name: "asha name",
      username: "ravi",
      currentPassword: PASSWORD,
      password: "newpass1",
    };
    expect(await errorOf(updateMe(db, op, body, "s1"))).toEqual({
      status: 409,
      message: 'Username "ravi" is already taken.',
    });
    expect(hashOf(op.id)).toBe(before);
  });

  it("lets an admin and an operator each change their own password (self mode)", async () => {
    for (const [username, role] of [
      ["boss", "admin"],
      ["asha", "operator"],
    ] as const) {
      const me = await addUser(username, role, factoryOne);
      const body = { name: me.name, username, currentPassword: PASSWORD, password: "fresh-pw" };

      expect(await statusOf(updateMe(db, me, body, undefined))).toBe(200);
      expect(await verifyPassword({ hash: hashOf(me.id), password: "fresh-pw" })).toBe(true);
    }
  });

  it("stores a password with spaces as typed (F20)", async () => {
    const op = await addUser("asha", "operator", factoryOne);

    const body = {
      name: "asha name",
      username: "asha",
      currentPassword: PASSWORD,
      password: " pw1234 ",
    };
    await updateMe(db, op, body, "s1");

    expect(await verifyPassword({ hash: hashOf(op.id), password: " pw1234 " })).toBe(true);
    expect(await verifyPassword({ hash: hashOf(op.id), password: "pw1234" })).toBe(false);
  });

  it("refuses a session whose user is not in its factory", async () => {
    const op = await addUser("asha", "operator", factoryOne);

    expect(
      await errorOf(
        updateMe(
          db,
          { ...op, factoryId: factoryTwo },
          { name: "new name", username: "asha" },
          "s1",
        ),
      ),
    ).toEqual({ status: 404, message: "User not found." });
    expect(userRow(op.id)).toMatchObject({ name: "asha name" });
  });
});
