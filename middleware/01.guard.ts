// The one route guard: every page and API request passes here before its handler.
import { defineMiddleware } from "void";
import { getUser, type AuthUser } from "void/auth";

import {
  isBlockedAuthPath,
  isFactoryPhotoApi,
  isPublicPath,
  normalizePath,
} from "@/server/guard/public-paths";
import { sanitizeRedirectPath } from "@/server/guard/redirect";
import { isCrossOriginWrite } from "@/server/guard/same-origin";
import { clientIp, enforceRateLimit } from "@/server/rate-limit/enforce";

/** The only user fields pages ever see. */
export type SharedUser = Pick<AuthUser, "id" | "name" | "role" | "factoryId"> & {
  username: string | null;
};

declare module "void" {
  interface CloudContextVariables {
    shared: { user: SharedUser | null };
  }
}

const UNAVAILABLE = "Service temporarily unavailable. Please try again.";
const UNAVAILABLE_HEADERS = { "Retry-After": "5" };

export default defineMiddleware(async (c, next) => {
  const request = c.req.raw;
  const url = new URL(request.url);
  // Checks match the normalised path, so case, `//`, a trailing `/` or `%2D` can't slip past.
  const path = normalizePath(url.pathname);
  if (path === null || isBlockedAuthPath(path)) return c.json({ error: "Not found" }, 404);
  if (isCrossOriginWrite(request, path)) {
    return c.json({ error: "Cross-origin request blocked." }, 403);
  }
  const isApi = path.startsWith("/api/");

  let user: AuthUser | null;
  try {
    user = getUser();
  } catch (err: unknown) {
    // The session store could not be read. The session may be fine, so ask for a retry.
    console.error("guard: session lookup failed", err);
    return isApi
      ? c.json({ error: UNAVAILABLE }, 503, UNAVAILABLE_HEADERS)
      : c.text(UNAVAILABLE, 503, UNAVAILABLE_HEADERS);
  }
  c.set("shared", { user: user && pickShared(user) });

  if (user) {
    if (path !== "/login") return next();
    return c.redirect(sanitizeRedirectPath(url.searchParams.get("next")), 302);
  }
  // Public entries match the raw path exactly: the router is case-sensitive and keeps %2F, so a
  // non-canonical variant could reach a different route than the one listed.
  if (
    isPublicPath(c.req.method, url.pathname) ||
    isFactoryPhotoApi(c.req.method, url.pathname, request.headers.has("x-api-key"))
  ) {
    return next();
  }

  // Signed-out requests are counted per address and get a 429 over the limit. The session lookup
  // above has already run, so this limits the 401s and login redirects, not the lookups.
  const limited = await enforceRateLimit("anonymous", clientIp(request));
  if (limited) return limited;

  if (isApi) return c.json({ error: "Unauthorized" }, 401);

  const target = sanitizeRedirectPath(`${url.pathname}${url.search}`);
  return c.redirect(target === "/" ? "/login" : `/login?next=${encodeURIComponent(target)}`, 302);
});

function pickShared({ id, name, username, role, factoryId }: AuthUser): SharedUser {
  return { id, name, username: username ?? null, role, factoryId };
}
