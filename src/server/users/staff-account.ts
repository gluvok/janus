/**
 * Staff accounts in Better Auth's tables: rows for new users, and the D1 statements that create
 * and edit them. Shared by the seed scripts and the Worker. Better Auth dates are ms (F19).
 */

import { hashPassword } from "better-auth/crypto";

export type StaffRole = "admin" | "manager" | "operator";

/** `F` is the factory id: a number, or a SQL expression in the seed scripts. */
export interface StaffUser<F = number> {
  username: string;
  name: string;
  role: StaffRole;
  factoryId: F;
  password: string;
}

export interface StaffUserRow<F = number> {
  id: string;
  name: string;
  email: string;
  emailVerified: false;
  createdAt: number;
  updatedAt: number;
  username: string;
  displayUsername: string;
  role: StaffRole;
  factoryId: F;
}

export interface StaffAccountRow {
  id: string;
  accountId: string;
  providerId: "credential";
  userId: string;
  password: string;
  createdAt: number;
  updatedAt: number;
}

export interface StaffRows<F = number> {
  user: StaffUserRow<F>[];
  account: StaffAccountRow[];
  /** User id by the username as given. */
  ids: Map<string, string>;
}

const PASSWORD_MIN = 6;
const PASSWORD_MAX = 128;

/** The one password rule (F20): 6 to 128 characters, counted and stored as typed, never trimmed. */
export function checkPassword(password: string): string {
  if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) {
    throw new Error("Password must be 6 to 128 characters");
  }
  return password;
}

export async function staffRows<F = number>(
  users: StaffUser<F>[],
  now = Date.now(),
): Promise<StaffRows<F>> {
  const built = await Promise.all(
    users.map(async (u) => {
      const id = crypto.randomUUID();
      const user: StaffUserRow<F> = {
        id,
        name: u.name,
        // Better Auth requires a unique email; staff never use it, and it never changes (F5).
        email: `${id}@janus.invalid`,
        emailVerified: false,
        createdAt: now,
        updatedAt: now,
        // The username plugin stores and looks up usernames lowercased.
        username: u.username.toLowerCase(),
        displayUsername: u.username,
        role: u.role,
        factoryId: u.factoryId,
      };
      const account: StaffAccountRow = {
        id: crypto.randomUUID(),
        accountId: id,
        providerId: "credential",
        userId: id,
        password: await hashPassword(checkPassword(u.password)),
        createdAt: now,
        updatedAt: now,
      };
      return { user, account };
    }),
  );
  return {
    user: built.map((b) => b.user),
    account: built.map((b) => b.account),
    ids: new Map(users.map((u, i) => [u.username, built[i].user.id])),
  };
}

/**
 * A factory id not known yet, such as `(SELECT id FROM factories WHERE api_key_hash = ?)` for a
 * factory inserted earlier in the same batch. `sql` uses only `?` placeholders, one per bind.
 */
export interface FactoryIdSubquery {
  sql: string;
  binds: Array<string | number>;
}

function factoryIdSql(factoryId: number | FactoryIdSubquery) {
  if (typeof factoryId === "number") return { sql: "?", binds: [factoryId] };
  const placeholders = factoryId.sql.split("?").length - 1;
  if (placeholders !== factoryId.binds.length || /\?\d/.test(factoryId.sql)) {
    throw new Error("Factory id subquery needs one plain ? placeholder per bind");
  }
  return factoryId;
}

/** One `user` and one credential `account` insert per staff member; run them in one batch. */
export function insertStaffStatements(
  db: D1Database,
  rows: Pick<StaffRows<number | FactoryIdSubquery>, "user" | "account">,
): D1PreparedStatement[] {
  const users = rows.user.map((u) => {
    const factory = factoryIdSql(u.factoryId);
    return db
      .prepare(
        `INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt, username, displayUsername, role, factoryId)
         VALUES (?, ?, ?, 0, ?, ?, ?, ?, ?, ${factory.sql})`,
      )
      .bind(
        u.id,
        u.name,
        u.email,
        u.createdAt,
        u.updatedAt,
        u.username,
        u.displayUsername,
        u.role,
        ...factory.binds,
      );
  });
  const accounts = rows.account.map((a) =>
    db
      .prepare(
        `INSERT INTO account (id, accountId, providerId, userId, password, createdAt, updatedAt)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`,
      )
      .bind(a.id, a.accountId, a.providerId, a.userId, a.password, a.createdAt, a.updatedAt),
  );
  return [...users, ...accounts];
}

interface UserUpdateFields {
  /** Target user. */
  id: string;
  /** The caller's factory; the target must be in it. */
  factoryId: number;
  /** The signed-in caller. */
  actorId: string;
  name?: string;
  username?: string;
  passwordHash?: string;
  /** The caller's own session, kept when the change would sign the target out (self mode). */
  keepSessionId?: string;
}

/**
 * `admin`: an admin edits another non-admin user of the factory.
 * `self`: a user edits their own account; no role check and no role write.
 */
export type UserUpdate =
  | (UserUpdateFields & { mode: "admin"; role?: StaffRole })
  | (UserUpdateFields & { mode: "self"; role?: never });

// ?1 target id, ?2 factory id, ?3 actor id in every statement below.
const GUARD = {
  admin: `id = ?1 AND factoryId = ?2 AND id <> ?3 AND role <> 'admin'`,
  self: `id = ?1 AND factoryId = ?2 AND id = ?3`,
} as const;

/** The guard as a SQL condition with its binds, for a batch guard statement. */
export function userUpdateGuard(input: UserUpdate): {
  sql: string;
  binds: [string, number, string];
} {
  return {
    sql: `EXISTS (SELECT 1 FROM "user" WHERE ${GUARD[input.mode]})`,
    binds: [input.id, input.factoryId, input.actorId],
  };
}

/** Binds that start with the guard's ?1-?3; `p(value)` appends one and returns its placeholder. */
function binds(input: UserUpdate) {
  const args: Array<string | number> = [...userUpdateGuard(input).binds];
  return { args, p: (value: string | number) => `?${args.push(value)}` };
}

/**
 * Statements for one batch that edits a staff account (A7). Each carries the same guard, so a
 * target outside the factory, another admin, or the wrong mode changes no row in any table.
 * The `"user"` UPDATE runs last: the guard and the change checks all read the row as it was.
 * Sessions are deleted when the password is set, or the username or role really changes.
 * A refused guard is a silent no-op (0 rows, no throw): wrap the batch with `runGuarded` and
 * `userUpdateGuard(input)`, or check `meta.changes` of the last result.
 */
export function userUpdateStatements(db: D1Database, input: UserUpdate): D1PreparedStatement[] {
  const guard = userUpdateGuard(input).sql;
  const role = input.mode === "admin" ? input.role : undefined;
  const username = input.username?.toLowerCase();
  const now = Date.now();
  const statements: D1PreparedStatement[] = [];

  if (input.passwordHash !== undefined) {
    const { args, p } = binds(input);
    const sql = `UPDATE account SET password = ${p(input.passwordHash)}, updatedAt = ${p(now)}
      WHERE userId = ?1 AND providerId = 'credential' AND ${guard}`;
    statements.push(db.prepare(sql).bind(...args));
  }

  {
    const { args, p } = binds(input);
    const changes = [
      ...(input.passwordHash !== undefined ? ["1"] : []),
      ...(username !== undefined ? [`username IS NOT ${p(username)}`] : []),
      ...(role !== undefined ? [`role IS NOT ${p(role)}`] : []),
    ];
    if (changes.length > 0) {
      const keep = input.keepSessionId !== undefined ? `AND id <> ${p(input.keepSessionId)}` : "";
      const sql = `DELETE FROM session WHERE userId = ?1 ${keep}
        AND EXISTS (SELECT 1 FROM "user" WHERE ${GUARD[input.mode]} AND (${changes.join(" OR ")}))`;
      statements.push(db.prepare(sql).bind(...args));
    }
  }

  const { args, p } = binds(input);
  const set = [
    `updatedAt = ${p(now)}`,
    ...(input.name !== undefined ? [`name = ${p(input.name)}`] : []),
    ...(input.username !== undefined
      ? [`username = ${p(input.username.toLowerCase())}`, `displayUsername = ${p(input.username)}`]
      : []),
    ...(role !== undefined ? [`role = ${p(role)}`] : []),
  ];
  statements.push(
    db.prepare(`UPDATE "user" SET ${set.join(", ")} WHERE ${GUARD[input.mode]}`).bind(...args),
  );
  return statements;
}

const TAKEN = /UNIQUE constraint failed: user\.(?:username|email)\b/;

/** A unique failure on `user.username` or `user.email`, as D1 or node:sqlite reports it (F5). */
export function isUsernameTakenError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return TAKEN.test(err.message) || isUsernameTakenError(err.cause);
}
