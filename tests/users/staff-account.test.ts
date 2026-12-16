import { verifyPassword } from "better-auth/crypto";
import type { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  type StaffUser,
  type UserUpdate,
  insertStaffStatements,
  isUsernameTakenError,
  staffRows,
  userUpdateStatements,
} from "@/server/users/staff-account";

import { asD1, openDb } from "../device-ingest/sqlite-d1";

const NOW = Date.UTC(2030, 0, 1);
const F1 = 1;
const F2 = 2;

const staff = (username: string, role: StaffUser["role"], factoryId: number): StaffUser => ({
  username,
  name: `${username} name`,
  role,
  factoryId,
  password: `${username}-pw`,
});

afterEach(() => vi.restoreAllMocks());

describe("staffRows", () => {
  it("builds user and credential rows: id email, lowercased username, ms dates, global UUIDs", async () => {
    const uuid = vi.spyOn(globalThis.crypto, "randomUUID");
    const { user, account, ids } = await staffRows([staff("Admin_One", "admin", F1)], NOW);

    expect(uuid).toHaveBeenCalledTimes(2);
    const [u] = user;
    const [a] = account;
    expect(ids.get("Admin_One")).toBe(u.id);
    expect(u.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(u.email).toBe(`${u.id}@janus.invalid`);
    expect(u.username).toBe("admin_one");
    expect(u.displayUsername).toBe("Admin_One");
    expect(u).toMatchObject({ role: "admin", factoryId: F1, createdAt: NOW, updatedAt: NOW });
    expect(a).toMatchObject({
      accountId: u.id,
      userId: u.id,
      providerId: "credential",
      createdAt: NOW,
      updatedAt: NOW,
    });
    expect(a.id).not.toBe(u.id);
  });

  it("hashes the password as typed, without trimming", async () => {
    const { account } = await staffRows([{ ...staff("op", "operator", F1), password: " pass12 " }]);
    const hash = account[0].password;

    expect(hash).not.toContain("pass12");
    expect(await verifyPassword({ hash, password: " pass12 " })).toBe(true);
    expect(await verifyPassword({ hash, password: "pass12" })).toBe(false);
  });

  it("refuses passwords outside 6 to 128 characters, counting spaces", async () => {
    const make = (password: string) => staffRows([{ ...staff("op", "operator", F1), password }]);

    await expect(make("12345")).rejects.toThrow("Password must be 6 to 128 characters");
    await expect(make(" 1234")).rejects.toThrow("Password must be 6 to 128 characters");
    await expect(make("x".repeat(129))).rejects.toThrow("Password must be 6 to 128 characters");
    await expect(make(" 1234 ")).resolves.toBeDefined();
    await expect(make("x".repeat(128))).resolves.toBeDefined();
  });
});

describe("D1 writers", () => {
  let sqlite: DatabaseSync;
  let db: D1Database;
  let ids: Map<string, string>;
  const id = (username: string) => ids.get(username) ?? "";

  const rows = (sql: string, ...args: string[]) => sqlite.prepare(sql).all(...args);
  const sessionsOf = (username: string) =>
    rows(`SELECT id FROM session WHERE userId = ? ORDER BY id`, id(username)).map((r) => r.id);
  const userOf = (username: string) =>
    sqlite.prepare(`SELECT * FROM "user" WHERE id = ?`).get(id(username));
  const passwordOf = (username: string) =>
    sqlite.prepare(`SELECT password FROM account WHERE userId = ?`).get(id(username))?.password;
  const snapshot = () => ({
    user: rows(`SELECT * FROM "user" ORDER BY id`),
    account: rows(`SELECT * FROM account ORDER BY id`),
    session: rows(`SELECT * FROM session ORDER BY id`),
  });
  const update = (input: UserUpdate) => db.batch(userUpdateStatements(db, input));

  beforeEach(async () => {
    sqlite = openDb();
    db = asD1(sqlite);
    const created = await staffRows(
      [
        staff("admin1", "admin", F1),
        staff("Admin1b", "admin", F1),
        staff("manager1", "manager", F1),
        staff("operator1", "operator", F1),
        staff("operator2", "operator", F2),
      ],
      NOW,
    );
    ids = created.ids;
    await db.batch(insertStaffStatements(db, created));
    const insertSession = sqlite.prepare(
      `INSERT INTO session (id, expiresAt, token, createdAt, updatedAt, userId) VALUES (?, ?, ?, ?, ?, ?)`,
    );
    for (const username of ids.keys()) {
      for (const n of [1, 2]) {
        const sid = `${username}-s${n}`;
        insertSession.run(sid, NOW + 3_600_000, `tok-${sid}`, NOW, NOW, id(username));
      }
    }
  });

  it("inserts user and credential rows that read back with integer ms dates", () => {
    const user = userOf("Admin1b");
    expect(user).toMatchObject({
      username: "admin1b",
      displayUsername: "Admin1b",
      email: `${id("Admin1b")}@janus.invalid`,
      emailVerified: 0,
      role: "admin",
      factoryId: F1,
      createdAt: NOW,
      updatedAt: NOW,
    });
    expect(
      sqlite
        .prepare(`SELECT providerId, accountId FROM account WHERE userId = ?`)
        .get(id("Admin1b")),
    ).toEqual({ providerId: "credential", accountId: id("Admin1b") });
  });

  it("inserts a new factory and its admin in one batch, the admin's factoryId from a subquery", async () => {
    sqlite.exec(
      `INSERT INTO factories (name, api_key_hash) VALUES ('Older Factory', '${"b".repeat(64)}')`,
    );
    const keyHash = "a".repeat(64);
    const created = await staffRows(
      [
        {
          ...staff("onboard_admin", "admin", F1),
          factoryId: { sql: "(SELECT id FROM factories WHERE api_key_hash = ?)", binds: [keyHash] },
        },
      ],
      NOW,
    );

    await db.batch([
      db
        .prepare(`INSERT INTO factories (name, api_key_hash) VALUES (?1, ?2)`)
        .bind("New Factory", keyHash),
      ...insertStaffStatements(db, created),
    ]);

    const adminId = created.ids.get("onboard_admin") ?? "";
    const factory = sqlite.prepare(`SELECT id FROM factories WHERE api_key_hash = ?`).get(keyHash);
    expect(factory?.id).toBe(2);
    expect(sqlite.prepare(`SELECT factoryId, role FROM "user" WHERE id = ?`).get(adminId)).toEqual({
      factoryId: 2,
      role: "admin",
    });
    expect(
      sqlite.prepare(`SELECT count(*) AS n FROM account WHERE userId = ?`).get(adminId),
    ).toEqual({ n: 1 });
  });

  it("refuses a factory subquery whose placeholders do not match its binds", async () => {
    const created = await staffRows(
      [
        {
          ...staff("bad", "admin", F1),
          factoryId: { sql: "(SELECT id FROM factories WHERE api_key_hash = ?)", binds: [] },
        },
      ],
      NOW,
    );
    expect(() => insertStaffStatements(db, created)).toThrow("placeholder");
  });

  it("a role change by an admin deletes every session of the target and stamps ms updatedAt", async () => {
    const before = Date.now();
    await update({
      mode: "admin",
      id: id("operator1"),
      factoryId: F1,
      actorId: id("admin1"),
      role: "manager",
    });

    expect(sessionsOf("operator1")).toEqual([]);
    expect(sessionsOf("manager1")).toHaveLength(2);
    const user = userOf("operator1");
    expect(user?.role).toBe("manager");
    expect(Number.isInteger(user?.updatedAt)).toBe(true);
    expect(user?.updatedAt).toBeGreaterThanOrEqual(before);
  });

  it("an admin password reset writes the hash and signs the target out", async () => {
    await update({
      mode: "admin",
      id: id("manager1"),
      factoryId: F1,
      actorId: id("admin1"),
      passwordHash: "new-hash",
    });

    expect(passwordOf("manager1")).toBe("new-hash");
    expect(sessionsOf("manager1")).toEqual([]);
  });

  it("a rename to a new username signs out; resending the same username and role does not", async () => {
    const actor = { mode: "admin", factoryId: F1, actorId: id("admin1") } as const;
    await update({
      ...actor,
      id: id("operator1"),
      name: "Renamed",
      username: "operator1",
      role: "operator",
    });
    expect(userOf("operator1")?.name).toBe("Renamed");
    expect(sessionsOf("operator1")).toHaveLength(2);

    await update({ ...actor, id: id("operator1"), username: "Gate.Op-1" });
    expect(userOf("operator1")).toMatchObject({
      username: "gate.op-1",
      displayUsername: "Gate.Op-1",
    });
    expect(sessionsOf("operator1")).toEqual([]);
  });

  it("a self change with keepSessionId keeps exactly that session", async () => {
    await update({
      mode: "self",
      id: id("operator1"),
      factoryId: F1,
      actorId: id("operator1"),
      passwordHash: "self-hash",
      keepSessionId: "operator1-s2",
    });

    expect(sessionsOf("operator1")).toEqual(["operator1-s2"]);
    expect(passwordOf("operator1")).toBe("self-hash");
    expect(Number.isInteger(userOf("operator1")?.updatedAt)).toBe(true);
  });

  it("self mode works for an admin editing their own account", async () => {
    await update({
      mode: "self",
      id: id("admin1"),
      factoryId: F1,
      actorId: id("admin1"),
      passwordHash: "admin-self-hash",
      keepSessionId: "admin1-s1",
    });

    expect(passwordOf("admin1")).toBe("admin-self-hash");
    expect(sessionsOf("admin1")).toEqual(["admin1-s1"]);
  });

  it.each<[string, () => UserUpdate]>([
    [
      "a cross-factory target",
      () => ({ mode: "admin", id: id("operator2"), factoryId: F1, actorId: id("admin1") }),
    ],
    [
      "another admin",
      () => ({ mode: "admin", id: id("Admin1b"), factoryId: F1, actorId: id("admin1") }),
    ],
    [
      "the actor in admin-edit mode",
      () => ({ mode: "admin", id: id("operator1"), factoryId: F1, actorId: id("operator1") }),
    ],
    [
      "someone else in self mode",
      () => ({ mode: "self", id: id("operator1"), factoryId: F1, actorId: id("admin1") }),
    ],
    [
      "self mode in another factory",
      () => ({ mode: "self", id: id("operator2"), factoryId: F1, actorId: id("operator2") }),
    ],
  ])("changes no row in user, account or session for %s", async (_, target) => {
    const before = snapshot();
    const edit = target();
    await update(
      edit.mode === "admin"
        ? { ...edit, name: "X", username: "hijacked", role: "manager", passwordHash: "evil" }
        : { ...edit, name: "X", username: "hijacked", passwordHash: "evil" },
    );

    expect(snapshot()).toEqual(before);
  });

  it("never writes a role in self mode, even when one is smuggled in", async () => {
    const smuggled = {
      mode: "self",
      id: id("operator1"),
      factoryId: F1,
      actorId: id("operator1"),
      role: "admin",
    } as unknown as UserUpdate;
    await update(smuggled);

    expect(userOf("operator1")?.role).toBe("operator");
  });

  it("maps a taken username to isUsernameTakenError and rolls the whole batch back", async () => {
    const before = snapshot();
    const error = await update({
      mode: "admin",
      id: id("operator1"),
      factoryId: F1,
      actorId: id("admin1"),
      username: "MANAGER1",
      passwordHash: "x",
    }).catch((e: unknown) => e);

    expect(isUsernameTakenError(error)).toBe(true);
    expect(snapshot()).toEqual(before);
  });

  it("recognises a taken email from node:sqlite", () => {
    let error: unknown;
    try {
      sqlite
        .prepare(
          `INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt, role, factoryId)
           VALUES ('other', 'n', ?, 0, 0, 0, 'operator', 1)`,
        )
        .run(`${id("admin1")}@janus.invalid`);
    } catch (e) {
      error = e;
    }
    expect(isUsernameTakenError(error)).toBe(true);
  });
});

describe("isUsernameTakenError", () => {
  it.each([
    "D1_ERROR: UNIQUE constraint failed: user.username: SQLITE_CONSTRAINT",
    "D1_ERROR: UNIQUE constraint failed: user.email: SQLITE_CONSTRAINT (extended: SQLITE_CONSTRAINT_UNIQUE)",
    "UNIQUE constraint failed: user.username",
  ])("is true for %s", (message) => {
    expect(isUsernameTakenError(new Error(message))).toBe(true);
    expect(isUsernameTakenError(new Error("D1_BATCH", { cause: new Error(message) }))).toBe(true);
  });

  it.each<unknown>([
    new Error("UNIQUE constraint failed: user.id"),
    new Error("UNIQUE constraint failed: session.token"),
    new Error("UNIQUE constraint failed: user.usernames"),
    new Error("NOT NULL constraint failed: user.username"),
    "UNIQUE constraint failed: user.username",
    null,
  ])("is false for %s", (error) => {
    expect(isUsernameTakenError(error)).toBe(false);
  });
});
