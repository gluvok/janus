// Admin writes on staff accounts: POST, PATCH and DELETE of MIG/app/api/users/route.ts:33-83 with
// the texts of its _lib/{create,update,delete}-user(s).ts. Every query is scoped to the session
// factory. Each export takes the raw D1 binding and returns a withUser handler.
import { hashPassword } from "better-auth/crypto";
import type { CloudContext } from "void";

import { RBAC_MATRIX } from "@/lib/rbac";
import {
  ADMIN_ROLE,
  type User,
  createUserSchema,
  deleteUserSchema,
  updateUserSchema,
} from "@/schemas/users";
import { guardStatement, isStaleGuardError, runGuarded } from "@/server/db/guarded-batch";
import { ServiceError } from "@/server/http/errors";
import { parseJson } from "@/server/http/request";
import { withUser } from "@/server/http/with-user";

import {
  type StaffUserRow,
  insertStaffStatements,
  isUsernameTakenError,
  staffRows,
  userUpdateGuard,
  userUpdateStatements,
} from "./staff-account";

const BAD_REQUEST = 400;
const FORBIDDEN = 403;
const NOT_FOUND = 404;
const CONFLICT = 409;
const CREATED = 201;

const MANAGE = { roles: RBAC_MATRIX.users.manage };
const USER_NOT_FOUND = "User not found or has been deleted.";
const FOREIGN_KEY = /FOREIGN KEY constraint failed/;

type UserRecord = Pick<
  StaffUserRow,
  "id" | "username" | "name" | "role" | "factoryId" | "createdAt" | "updatedAt"
>;

/** The `user` row as userSchema reads it: snake_case, ISO dates from ms. */
const toUser = (u: UserRecord): User => ({
  id: u.id,
  username: u.username,
  name: u.name,
  role: u.role,
  factory_id: u.factoryId,
  created_at: new Date(u.createdAt).toISOString(),
  updated_at: new Date(u.updatedAt).toISOString(),
});

const findUser = (db: D1Database, id: string, factoryId: number) =>
  db
    .prepare(
      `SELECT id, username, name, role, factoryId, createdAt, updatedAt
       FROM "user" WHERE id = ?1 AND factoryId = ?2`,
    )
    .bind(id, factoryId)
    .first<UserRecord>();

const usernameTaken = (username: string) =>
  new ServiceError(`Username "${username}" is already taken.`, CONFLICT);

const hasForeignKeyError = (err: unknown): boolean =>
  err instanceof Error && (FOREIGN_KEY.test(err.message) || hasForeignKeyError(err.cause));

export const createUser = (db: D1Database) =>
  withUser(
    "user_write",
    async (c: CloudContext, actor) => {
      // createUserSchema is strict: a factory id in the body is a 400, never used.
      const input = await parseJson(c.req.raw, createUserSchema);
      const rows = await staffRows([{ ...input, factoryId: actor.factoryId }]);
      try {
        await db.batch(insertStaffStatements(db, rows));
      } catch (err) {
        if (isUsernameTakenError(err)) throw usernameTaken(input.username);
        throw err;
      }
      return Response.json(
        { data: toUser(rows.user[0]), message: "Staff user created successfully." },
        { status: CREATED },
      );
    },
    MANAGE,
  );

export const updateUser = (db: D1Database) =>
  withUser(
    "user_write",
    async (c: CloudContext, actor) => {
      const input = await parseJson(c.req.raw, updateUserSchema);
      // Own-account changes go through /api/users/me, which asks for the current password.
      if (input.id === actor.id) {
        throw new ServiceError("Edit your own account from the account dialog.", FORBIDDEN);
      }
      const target = await findUser(db, input.id, actor.factoryId);
      if (!target) throw new ServiceError(USER_NOT_FOUND, NOT_FOUND);
      if (target.role === ADMIN_ROLE) {
        throw new ServiceError("Administrators cannot edit another administrator.", FORBIDDEN);
      }

      const update = {
        mode: "admin" as const,
        id: input.id,
        factoryId: actor.factoryId,
        actorId: actor.id,
        name: input.name,
        username: input.username,
        role: input.role,
        ...(input.password ? { passwordHash: await hashPassword(input.password) } : {}),
      };
      const guard = userUpdateGuard(update);
      try {
        await runGuarded(
          db,
          guardStatement(db, guard.sql, guard.binds),
          userUpdateStatements(db, update),
        );
      } catch (err) {
        // The guard re-checks factory and role in the write: deleted or promoted since the read.
        if (isStaleGuardError(err)) throw new ServiceError(USER_NOT_FOUND, NOT_FOUND);
        if (isUsernameTakenError(err)) throw usernameTaken(input.username);
        throw err;
      }

      const updated = await findUser(db, input.id, actor.factoryId);
      if (!updated) throw new ServiceError(USER_NOT_FOUND, NOT_FOUND);
      return { data: toUser(updated), message: "Account updated successfully." };
    },
    MANAGE,
  );

export const deleteUsers = (db: D1Database) =>
  withUser(
    "user_write",
    async (c: CloudContext, actor) => {
      const { ids } = await parseJson(c.req.raw, deleteUserSchema);
      if (ids.includes(actor.id)) {
        throw new ServiceError("You cannot delete your own account.", BAD_REQUEST);
      }
      const idList = JSON.stringify(ids);
      const admin = await db
        .prepare(
          `SELECT 1 FROM "user" WHERE id IN (SELECT value FROM json_each(?1))
           AND factoryId = ?2 AND role = 'admin' LIMIT 1`,
        )
        .bind(idList, actor.factoryId)
        .first();
      if (admin) {
        throw new ServiceError("Administrators cannot delete another administrator.", FORBIDDEN);
      }

      let deleted: number;
      try {
        // role <> 'admin' again in the write, so an account promoted since the check survives.
        // RETURNING counts users only: meta.changes may include cascaded session/account rows.
        const { results } = await db
          .prepare(
            `DELETE FROM "user" WHERE id IN (SELECT value FROM json_each(?1))
             AND factoryId = ?2 AND role <> 'admin' RETURNING id`,
          )
          .bind(idList, actor.factoryId)
          .all();
        deleted = results.length;
      } catch (err) {
        if (hasForeignKeyError(err)) {
          throw new ServiceError(
            "Cannot delete user account(s) that have created manual entries, changelog records or support requests.",
            CONFLICT,
          );
        }
        throw err;
      }
      if (deleted === 0) {
        throw new ServiceError("No users found matching the specified ID(s).", NOT_FOUND);
      }
      return {
        success: true,
        message: `Successfully deleted ${deleted} account${deleted > 1 ? "s" : ""}.`,
      };
    },
    MANAGE,
  );
