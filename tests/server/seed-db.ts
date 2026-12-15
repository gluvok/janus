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
