import { defineHandler } from "void";
import { getAuth } from "void/auth";

import { toErrorResponse } from "@/server/http/errors";
import { clientIp, enforceRateLimit } from "@/server/rate-limit/enforce";

// POST /api/logout (MIG/app/api/auth/logout/route.ts): public, so a signed-out browser gets the
// same 200. Better Auth's signOut deletes the session row and expires its cookie. A direct
// auth.api call skips the router, where disabledPaths (`/sign-out`) applies
// (better-auth/dist/api/index.mjs:169-171), so the endpoint stays closed to the browser.
export const POST = defineHandler(async (c) => {
  try {
    const limited = await enforceRateLimit("logout_ip", clientIp(c.req.raw));
    if (limited) return limited;

    const res = await getAuth(c).api.signOut({ headers: c.req.raw.headers, asResponse: true });
    const out = c.json({ message: "Logged out successfully" });
    // Void drops a cookie the route already sends, so passing these on never doubles them.
    for (const cookie of res.headers.getSetCookie()) out.headers.append("set-cookie", cookie);
    return out;
  } catch (err: unknown) {
    return toErrorResponse(err);
  }
});
