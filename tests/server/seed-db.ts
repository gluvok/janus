import type { DatabaseSync } from "node:sqlite";

/** Better Auth stores user dates as epoch milliseconds. */
const SEED_MS = Date.UTC(2030, 0, 1);

/** Distinct 64-char lowercase hex values; the schema CHECK and unique index need a real shape. */
const hashOf = (digit: string) => digit.repeat(64);

export interface SeededTenants {
  factories: { one: number; two: number };
  /** Two centers in factory one, one in factory two. */
  centers: { oneA: number; oneB: number; two: number };
  users: {
    adminOne: string;
    managerOne: string;
    operatorOne: string;
    adminTwo: string;
  };
}

const USER_ROWS = [
  { key: "adminOne", id: "admin-1", role: "admin", factoryId: 1 },
  { key: "managerOne", id: "manager-1", role: "manager", factoryId: 1 },
  { key: "operatorOne", id: "operator-1", role: "operator", factoryId: 1 },
  { key: "adminTwo", id: "admin-2", role: "admin", factoryId: 2 },
] as const;

/** Two factories, three centers and four users on a fresh `openDb()`; returns their ids. */
export function seedTenants(db: DatabaseSync): SeededTenants {
  const insertFactory = db.prepare("INSERT INTO factories (name, api_key_hash) VALUES (?, ?)");
  const factoryOne = Number(insertFactory.run("Factory One", hashOf("1")).lastInsertRowid);
  const factoryTwo = Number(insertFactory.run("Factory Two", hashOf("2")).lastInsertRowid);

  const insertCenter = db.prepare(
    "INSERT INTO centers (factory_id, name, api_key_hash) VALUES (?, ?, ?)",
  );
  const oneA = Number(insertCenter.run(factoryOne, "Center One A", hashOf("a")).lastInsertRowid);
  const oneB = Number(insertCenter.run(factoryOne, "Center One B", hashOf("b")).lastInsertRowid);
  const two = Number(insertCenter.run(factoryTwo, "Center Two A", hashOf("c")).lastInsertRowid);

  const insertUser = db.prepare(
    `INSERT INTO "user"
       (id, name, email, emailVerified, createdAt, updatedAt, username, displayUsername, role, factoryId)
     VALUES (?, ?, ?, 0, ?, ?, ?, ?, ?, ?)`,
  );
  for (const user of USER_ROWS) {
    const factoryId = user.factoryId === 1 ? factoryOne : factoryTwo;
    insertUser.run(
      user.id,
      `User ${user.id}`,
      `${user.id}@janus.invalid`,
      SEED_MS,
      SEED_MS,
      user.id,
      user.id,
      user.role,
      factoryId,
    );
  }

  return {
    factories: { one: factoryOne, two: factoryTwo },
    centers: { oneA, oneB, two },
    users: {
      adminOne: "admin-1",
      managerOne: "manager-1",
      operatorOne: "operator-1",
      adminTwo: "admin-2",
    },
  };
}

/** Staff with UUID ids, for code that validates user ids (`z.uuid()`). */
export const STAFF = {
  admin: { id: "00000000-0000-4000-8000-000000000001", role: "admin", factory: "one" },
  otherAdmin: { id: "00000000-0000-4000-8000-000000000002", role: "admin", factory: "one" },
  manager: { id: "00000000-0000-4000-8000-000000000003", role: "manager", factory: "one" },
  operator: { id: "00000000-0000-4000-8000-000000000004", role: "operator", factory: "one" },
  linked: { id: "00000000-0000-4000-8000-000000000005", role: "operator", factory: "one" },
  foreignAdmin: { id: "00000000-0000-4000-8000-000000000006", role: "admin", factory: "two" },
  foreignOperator: { id: "00000000-0000-4000-8000-000000000007", role: "operator", factory: "two" },
} as const;

export type StaffKey = keyof typeof STAFF;

/**
 * Adds STAFF to seeded tenants: username `staff.<key>`, one credential account and one session
 * each (session id `s-<user id>`). `linked` owns a support request, so deleting it hits the FK.
 */
export function seedStaff(db: DatabaseSync, tenants: SeededTenants) {
  const user = db.prepare(
    `INSERT INTO "user"
       (id, name, email, emailVerified, createdAt, updatedAt, username, displayUsername, role, factoryId)
     VALUES (?1, ?2, ?1 || '@janus.invalid', 0, ?3, ?3, ?4, ?4, ?5, ?6)`,
  );
  const account = db.prepare(
    `INSERT INTO account (id, accountId, providerId, userId, password, createdAt, updatedAt)
     VALUES ('a-' || ?1, ?1, 'credential', ?1, 'not-a-hash', ?2, ?2)`,
  );
  const session = db.prepare(
    `INSERT INTO session (id, expiresAt, token, createdAt, updatedAt, userId)
     VALUES ('s-' || ?1, ?2, 't-' || ?1, ?2, ?2, ?1)`,
  );
  for (const [key, { id, role, factory }] of Object.entries(STAFF)) {
    user.run(
      id,
      `Staff ${key}`,
      SEED_MS,
      `staff.${key.toLowerCase()}`,
      role,
      tenants.factories[factory],
    );
    account.run(id, SEED_MS);
    session.run(id, SEED_MS);
  }
  db.prepare("INSERT INTO support_requests (created_by, message) VALUES (?, ?)").run(
    STAFF.linked.id,
    "Help",
  );
}
