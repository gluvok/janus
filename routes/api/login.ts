import { env } from "cloudflare:workers";
import { defineHandler } from "void";
import { getAuth } from "void/auth";

import { loginSchema } from "@/schemas/login";
import { toErrorResponse } from "@/server/http/errors";
import { parseJson } from "@/server/http/request";
import {
  assertNotBlocked,
  clearFailures,
  clientIp,
  enforceRateLimit,
  recordFailure,
} from "@/server/rate-limit/enforce";
import { readAccount } from "@/server/users/me";

const UNAVAILABLE = "Sign-in is unavailable, try again later";

// POST /api/login: username sign-in (MIG/app/api/auth/login/route.ts). Forwarded to Better
// Auth's own handler (not auth.api) so its rate limits apply; the session cookie it sets is passed
// through. Bad credentials share one message, so the answer never says whether a username exists.
// The same-origin check is the route guard's (middleware/01.guard.ts).
export const POST = defineHandler(async (c) => {
  try {
    // Every attempt counts against the address, malformed ones included.
    const ip = clientIp(c.req.raw);
    const limited = await enforceRateLimit("login_ip", ip);
    if (limited) return limited;

    const body = await parseJson(c.req.raw, loginSchema);
    // The schema trims and lowercases the username, so `Admin` and `admin` share one budget (F4).
    // Known limit: peek, sign-in and record are separate calls, so parallel wrong guesses can
    // each pass the peek before any is recorded (as F12); login_ip bounds them.
    const failureKey = `${body.username}|${ip}`;
    const blocked = await assertNotBlocked("login_fail", failureKey);
    if (blocked) return blocked;

    const headers = new Headers(c.req.raw.headers);
    headers.delete("content-length");
    const res = await getAuth(c).handler(
      new Request(new URL("/api/auth/sign-in/username", c.req.url), {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      }),
    );
    if (res.status === 429) return c.json({ error: "Too many attempts, try again shortly" }, 429);
    // Wrong password, unknown user and a malformed username are all 4xx from Better Auth.
    if (res.status >= 400 && res.status < 500) {
      await recordFailure("login_fail", failureKey);
      return c.json({ error: "Invalid username or password." }, 401);
    }
    if (!res.ok) {
      console.error(`login: Better Auth sign-in returned ${res.status}`);
      return c.json({ error: UNAVAILABLE }, 502);
    }
    await clearFailures("login_fail", failureKey);

    const signedIn: { user?: { id?: unknown } } = await res.json();
    const account =
      typeof signedIn.user?.id === "string" ? await readAccount(env.DB, signedIn.user.id) : null;
    if (!account) {
      console.error("login: signed-in user has no account row");
      return c.json({ error: UNAVAILABLE }, 502);
    }

    const out = c.json({ data: account, message: "Logged in successfully" });
    for (const cookie of res.headers.getSetCookie()) out.headers.append("set-cookie", cookie);
    return out;
  } catch (err: unknown) {
    return toErrorResponse(err);
  }
});
