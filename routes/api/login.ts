import { defineHandler } from "void";
import { getAuth } from "void/auth";
import { z } from "zod";

const credentials = z.object({
  username: z.string().trim().min(1).max(64),
  password: z.string().min(1).max(128),
});

// POST /api/login: username sign-in. Forwarded to Better Auth's own handler (not auth.api) so
// its rate limits apply; the session cookie it sets is passed through. Bad credentials share
// one message, so the response never says whether a username exists.
export const POST = defineHandler.withValidator({ body: credentials })(async (c, { body }) => {
  // Login CSRF guard: only same-origin JSON requests. A cross-site page can send a form or
  // text/plain POST without a preflight, which would sign the visitor in as the attacker.
  const origin = c.req.header("origin");
  const isJson = c.req.header("content-type")?.split(";")[0]?.trim() === "application/json";
  if (!isJson) return c.json({ error: "Expected application/json" }, 415);
  if (origin !== new URL(c.req.url).origin) return c.json({ error: "Cross-origin login" }, 403);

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
    return c.json({ error: "Invalid username or password" }, 401);
  }
  if (!res.ok) {
    console.error(`login: Better Auth sign-in returned ${res.status}`);
    return c.json({ error: "Sign-in is unavailable, try again later" }, 502);
  }

  const out = c.json({ ok: true as const });
  for (const cookie of res.headers.getSetCookie()) out.headers.append("set-cookie", cookie);
  return out;
});
