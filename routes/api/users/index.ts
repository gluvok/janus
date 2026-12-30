// GET, POST, PATCH, DELETE /api/users: the staff list (any signed-in user) and admin writes.
// Thin wrapper: the list goes to the list engine, the writes to src/server/users/admin-users.ts.
import { env } from "cloudflare:workers";
import { defineHandler } from "void";
import { db } from "void/db";

import { withUser } from "@/server/http/with-user";
import { runList } from "@/server/list/engine";
import { wantsAll } from "@/server/list/parse";
import { usersSource } from "@/server/list/sources/users";
import { createUser, deleteUsers, updateUser } from "@/server/users/admin-users";

export const GET = defineHandler(
  withUser("read_users", (c, user) => {
    const params = new URL(c.req.url).searchParams;
    return runList(db, usersSource, params, user.factoryId, { all: wantsAll(params) });
  }),
);

export const POST = defineHandler((c) => createUser(env.DB)(c));
export const PATCH = defineHandler((c) => updateUser(env.DB)(c));
export const DELETE = defineHandler((c) => deleteUsers(env.DB)(c));
