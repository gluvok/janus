import { env } from "cloudflare:workers";
import { type CloudContext, defineHandler } from "void";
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
import { type Account, readAccount } from "@/server/users/me";

const UNAVAILABLE = "Sign-in is unavailable, try again later";

/** The account of the user Better Auth just signed in, or null when it cannot be read. */
async function readSignedInAccount(res: Response): Promise<Account | null> {
  try {
    const signedIn: { user?: { id?: unknown } } = await res.json();
    const id = signedIn.user?.id;
    const account = typeof id === "string" ? await readAccount(env.DB, id) : null;
    if (!account) console.error("login: signed-in user has no account row");
    return account;
  } catch (err: unknown) {
    console.error("login: reading the signed-in account failed", err);
    return null;
  }
}

/** Signs out the session in `res`'s Set-Cookie, as if the browser sent that cookie back. */
async function revokeNewSession(c: CloudContext, res: Response): Promise<void> {
  const cookie = res.headers
    .getSetCookie()
    .map((value) => value.split(";", 1)[0])
    .join("; ");
  try {
    await getAuth(c).api.signOut({ headers: new Headers({ cookie }) });
  } catch (err: unknown) {
    console.error("login: revoking the unused session failed", err);
  }
}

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

    const account = await readSignedInAccount(res);
    if (!account) {
      // Better Auth already created a session; revoke it so nobody is left holding it.
      await revokeNewSession(c, res);
      return c.json({ error: UNAVAILABLE }, 502);
    }
    await clearFailures("login_fail", failureKey);

    const out = c.json({ data: account, message: "Logged in successfully" });
    for (const cookie of res.headers.getSetCookie()) out.headers.append("set-cookie", cookie);
    return out;
  } catch (err: unknown) {
    return toErrorResponse(err);
  }
});
