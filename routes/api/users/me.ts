import { env } from "cloudflare:workers";
import { defineHandler } from "void";
import { getSession } from "void/auth";

import { parseJsonBody } from "@/server/http/request";
import { withUser } from "@/server/http/with-user";
import { getMe, updateMe } from "@/server/users/me";

// GET /api/users/me: the signed-in user and their factory.
export const GET = defineHandler(withUser("read_account", (_c, user) => getMe(env.DB, user)));

// PATCH /api/users/me: the account dialog's save; the caller's own session survives it.
export const PATCH = defineHandler(
  withUser("account_update", async (c, user) =>
    updateMe(env.DB, user, await parseJsonBody(c.req.raw), getSession()?.session.id),
  ),
);
