// The users list, replacing users_view (MIG/schema/05_views.sql:341-356) and the GET in
// MIG/app/api/users/route.ts:19-31. Better Auth's `user` table is camelCase with ms dates;
// rows come out snake_case with ISO dates, as userSchema reads them.
import { userTable } from "@auth-schema";
import { count, eq, sql } from "void/db";

import { USER_ROLES, type UserRow } from "@/schemas/users";

import type { ListDb, ListSource } from "../engine.ts";

/**
 * Other records reference the account, so deleting it would fail on a foreign key. Fixed SQL:
 * Drizzle renders a single-table column unqualified, and a bare "id" would read the inner table.
 */
const isLinked = sql<number>`(
  EXISTS (SELECT 1 FROM manual_entries e WHERE e.creator_id = "user".id)
  OR EXISTS (SELECT 1 FROM automatic_changelogs l WHERE l.actor_id = "user".id)
  OR EXISTS (SELECT 1 FROM manual_changelogs l WHERE l.actor_id = "user".id)
  OR EXISTS (SELECT 1 FROM support_requests s WHERE s.created_by = "user".id))`;

/** createdAt as ISO text: the engine compares the date range as ISO strings. */
const createdIso = sql`strftime('%Y-%m-%dT%H:%M:%fZ', ${userTable.createdAt} / 1000.0, 'unixepoch')`;

const rowsQuery = (db: ListDb) =>
  db
    .select({
      id: userTable.id,
      username: userTable.username,
      name: userTable.name,
      role: userTable.role,
      factory_id: userTable.factoryId,
      created_at: userTable.createdAt,
      updated_at: userTable.updatedAt,
      is_linked: isLinked,
    })
    .from(userTable)
    .$dynamic();

type RawUser = Awaited<ReturnType<ReturnType<typeof rowsQuery>["all"]>>[number];

export const usersSource: ListSource<RawUser, UserRow> = {
  rows: rowsQuery,
  count: (db) => db.select({ n: count() }).from(userTable).$dynamic(),
  scope: (factoryId) => eq(userTable.factoryId, factoryId),
  sortColumns: {
    id: userTable.id,
    username: userTable.username,
    name: userTable.name,
    role: userTable.role,
    created_at: userTable.createdAt,
    updated_at: userTable.updatedAt,
  },
  defaultSort: { col: "id", ascending: false },
  idColumn: userTable.id,
  idFilters: {},
  enumFilters: { role: { column: userTable.role, values: USER_ROLES } },
  textIdFilters: {},
  dateColumn: createdIso,
  search: {
    text: [userTable.name, userTable.username, userTable.role],
    integer: [],
    numeric: [],
    relations: [],
  },
  toRow: ({ username, created_at, updated_at, is_linked, ...row }) => ({
    ...row,
    // Staff are always created with a username; the column is nullable only in Better Auth.
    username: username ?? "",
    created_at: created_at.toISOString(),
    updated_at: updated_at.toISOString(),
    is_linked: is_linked === 1,
  }),
};
