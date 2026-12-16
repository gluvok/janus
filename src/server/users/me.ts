// The signed-in user's own account: GET and PATCH /api/users/me, and the login answer.
// Ported from MIG/app/api/users/me/route.ts and MIG/app/api/auth/login/route.ts.
import { hashPassword, verifyPassword } from "better-auth/crypto";

import type { Factory } from "@/schemas/factory";
import { createUpdateMeSchema } from "@/schemas/users";
import { guardStatement, isStaleGuardError, runGuarded } from "@/server/db/guarded-batch";
import { ServiceError } from "@/server/http/errors";
import { parseInput } from "@/server/http/request";
import type { SessionUser } from "@/server/http/with-user";
import { assertNotBlocked, clearFailures, recordFailure } from "@/server/rate-limit/enforce";

import { isUsernameTakenError, userUpdateGuard, userUpdateStatements } from "./staff-account";

const BAD_REQUEST = 400;
const NOT_FOUND = 404;
const CONFLICT = 409;
const USER_NOT_FOUND = "User not found.";

export interface Account {
  user: SessionUser;
  factory: Factory;
}

type AccountRow = SessionUser & {
  f_id: number;
  f_name: string;
  receipt_images_per_row: number;
  created_at: string;
  updated_at: string;
};

/** The user and their factory; the factory is always the user's own. Null when the user is gone. */
export async function readAccount(db: D1Database, userId: string): Promise<Account | null> {
  const row = await db
    .prepare(
      `SELECT u.id, u.name, u.username, u.role, u.factoryId, f.id AS f_id, f.name AS f_name,
              f.receipt_images_per_row, f.created_at, f.updated_at
       FROM "user" u JOIN factories f ON f.id = u.factoryId
       WHERE u.id = ?`,
    )
    .bind(userId)
    .first<AccountRow>();
  if (!row) return null;
  const { id, name, username, role, factoryId } = row;
  return {
    user: { id, name, username, role, factoryId },
    factory: {
      id: row.f_id,
      name: row.f_name,
      receipt_images_per_row: row.receipt_images_per_row,
      created_at: row.created_at,
      updated_at: row.updated_at,
    },
  };
}

/** GET /api/users/me. */
export async function getMe(db: D1Database, user: SessionUser): Promise<{ data: Account }> {
  const account = await readAccount(db, user.id);
  if (!account || account.user.factoryId !== user.factoryId) {
    throw new ServiceError(USER_NOT_FOUND, NOT_FOUND);
  }
  return { data: account };
}

/**
 * Checks the current password for a username or password change. Five wrong ones in 15 minutes
 * lock credential changes; the limiter fails closed. Returns a 429 response when locked.
 * Known limit: peek, verify and record are separate calls, so parallel wrong guesses can each
 * pass the peek before any is recorded (as F12 for the admin password); account_update (5 per
 * 15 minutes per user) bounds them.
 * Known limit: the password is verified, then a separate batch writes, so a concurrent password
 * change in between is not detected (the batch guard does not bind the verified hash).
 */
async function checkCurrentPassword(
  userId: string,
  hash: string | null,
  currentPassword: string,
): Promise<Response | null> {
  const blocked = await assertNotBlocked("account_password_fail", userId);
  if (blocked) return blocked;
  const isValid = hash !== null && (await verifyPassword({ hash, password: currentPassword }));
  if (!isValid) {
    await recordFailure("account_password_fail", userId);
    throw new ServiceError("Current password is incorrect.", BAD_REQUEST);
  }
  await clearFailures("account_password_fail", userId);
  return null;
}

/**
 * PATCH /api/users/me: name, username and password of the caller's own account, in one guarded
 * batch (self mode). Every other session of the user is deleted on a credential change;
 * `keepSessionId`, the caller's own session, stays.
 */
export async function updateMe(
  db: D1Database,
  user: SessionUser,
  body: unknown,
  keepSessionId: string | undefined,
): Promise<Response | { data: SessionUser; message: string }> {
  const { name, username, currentPassword, password } = parseInput(
    createUpdateMeSchema(user.username ?? ""),
    body,
  );

  const existing = await db
    .prepare(
      `SELECT u.username, a.password AS hash FROM "user" u
       LEFT JOIN account a ON a.userId = u.id AND a.providerId = 'credential'
       WHERE u.id = ? AND u.factoryId = ?`,
    )
    .bind(user.id, user.factoryId)
    .first<{ username: string | null; hash: string | null }>();
  if (!existing) throw new ServiceError(USER_NOT_FOUND, NOT_FOUND);

  if (Boolean(password) || username !== existing.username) {
    if (!currentPassword) {
      throw new ServiceError(
        "Current password is required to change your username or password.",
        BAD_REQUEST,
      );
    }
    const blocked = await checkCurrentPassword(user.id, existing.hash, currentPassword);
    if (blocked) return blocked;
  }

  const update = {
    mode: "self" as const,
    id: user.id,
    factoryId: user.factoryId,
    actorId: user.id,
    name,
    username,
    // Passwords are hashed as typed, never trimmed (F20).
    passwordHash: password ? await hashPassword(password) : undefined,
    keepSessionId,
  };
  const guard = userUpdateGuard(update);
  try {
    // F24 (accepted): a sign-in that verified the old password just before this batch can
    // create its session after the DELETE below, and that session survives. The window is
    // one password check long.
    await runGuarded(
      db,
      guardStatement(db, guard.sql, guard.binds),
      userUpdateStatements(db, update),
    );
  } catch (err: unknown) {
    if (isStaleGuardError(err)) throw new ServiceError(USER_NOT_FOUND, NOT_FOUND, { cause: err });
    if (isUsernameTakenError(err)) {
      throw new ServiceError(`Username "${username}" is already taken.`, CONFLICT, { cause: err });
    }
    throw err;
  }

  return {
    data: { ...user, name, username },
    message: "Account profile updated successfully.",
  };
}
