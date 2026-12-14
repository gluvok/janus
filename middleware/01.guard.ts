// The one route guard: every page and API request passes here before its handler.
import { defineMiddleware } from "void";
import { getUser, type AuthUser } from "void/auth";

import { isBlockedAuthPath, isPublicPath } from "@/server/guard/public-paths";
import { sanitizeRedirectPath } from "@/server/guard/redirect";
import { clientIp, enforceRateLimit } from "@/server/rate-limit/enforce";

// The username plugin adds this column, but auth.ts's spread plugin array drops it from AuthUser.
type SessionUser = AuthUser & { username?: string | null };

/** The only user fields pages ever see. */
export type SharedUser = Pick<AuthUser, "id" | "name" | "role" | "factoryId"> & {
  username: string | null;
};

declare module "void" {
  interface CloudContextVariables {
    shared: { user: SharedUser | null };
  }
}

export default defineMiddleware(async (c, next) => {
  const { method, path } = c.req;
  if (isBlockedAuthPath(path)) return c.json({ error: "Not found" }, 404);

  const user = getUser();
  c.set("shared", { user: user && pickShared(user) });
  if (user || isPublicPath(method, path)) return next();

  // Signed-out traffic is counted per address, so nobody can hammer the session lookup.
  const limited = await enforceRateLimit("anonymous", clientIp(c.req.raw));
  if (limited) return limited;

  if (path.startsWith("/api/")) return c.json({ error: "Unauthorized" }, 401);

  const target = sanitizeRedirectPath(`${path}${new URL(c.req.url).search}`);
  return c.redirect(target === "/" ? "/login" : `/login?next=${encodeURIComponent(target)}`, 302);
});

function pickShared({ id, name, username, role, factoryId }: SessionUser): SharedUser {
  return { id, name, username: username ?? null, role, factoryId };
}
