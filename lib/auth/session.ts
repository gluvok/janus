import "server-only";
import crypto from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { after, connection, type NextResponse } from "next/server";
import { parseCookie } from "cookie";
import { StatusCodes } from "http-status-codes";
import { env } from "@/env";
import { internalError } from "@/lib/api/errors";
import { supabase } from "@/lib/supabase";
import { USER_SELECT_PROJECTION, type User } from "@/lib/schemas/users";
import { FACTORY_SELECT_PROJECTION, type Factory } from "@/lib/schemas/factory";
import { SESSION_COOKIE_NAME, SESSION_TTL_SECONDS, getSessionCookieOptions } from "./cookies";
import { AuthError } from "./errors";
import { sha256Hex } from "./hash";

export interface SessionData {
  user: User;
  factory: Factory;
}

/**
 * `id` followed by its signature, both cookie-safe as they are. The label keeps these signatures
 * apart from any other use of the key. Rotating SUPABASE_SECRET_KEY signs everyone out, because
 * no token issued before it verifies any more.
 */
function signToken(id: string): string {
  const signature = crypto
    .createHmac("sha256", env.SUPABASE_SECRET_KEY)
    .update(`session-token:${id}`)
    .digest("base64url");
  return `${id}.${signature}`;
}

/**
 * Whether startSession issued `token`. Digests are compared so the comparison takes the same
 * time whatever was sent, and a token of any length or format is simply refused.
 */
export function isSignedToken(token: string): boolean {
  if (token.length > 128) return false;
  const [id] = token.split(".", 1);
  return crypto.timingSafeEqual(
    Buffer.from(sha256Hex(token)),
    Buffer.from(sha256Hex(signToken(id))),
  );
}

/**
 * Signs `userId` in on `response`: a new database session and its cookie. Only the token's
 * digest is stored, so a leaked sessions table can't be replayed as cookies.
 */
export async function startSession(response: NextResponse, userId: number): Promise<void> {
  const token = signToken(crypto.randomUUID());
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();

  const { error } = await supabase.from("sessions").insert({
    token_hash: sha256Hex(token),
    user_id: userId,
    expires_at: expiresAt,
  });
  if (error) internalError("[startSession] Insert failed", error);

  response.cookies.set({ value: token, ...getSessionCookieOptions(expiresAt) });
}

/**
 * Validates a session token against the database on every call, so a revoked session, a changed
 * role or new factory settings apply on the next request. Enforces 7-day session expiration.
 * A made-up token fails the signature check first, so it never costs a query.
 */
export async function getSessionUser(token: string): Promise<SessionData | null> {
  if (!isSignedToken(token)) return null;
  const tokenHash = sha256Hex(token);

  const { data, error } = await supabase
    .from("sessions")
    .select(
      `expires_at,
      user:users!user_id(${USER_SELECT_PROJECTION}, factory:factories!factory_id(${FACTORY_SELECT_PROJECTION}))` as const,
    )
    .eq("token_hash", tokenHash)
    .maybeSingle();

  // A failed lookup says nothing about the session: report it instead of signing the user out.
  if (error) internalError("[getSessionUser] Session lookup failed", error);
  if (!data) {
    return null;
  }

  const expiresAtMs = new Date(data.expires_at).getTime();
  if (expiresAtMs <= Date.now()) {
    // The expiry check already rejects it; removing the row doesn't need to hold the response.
    after(async () => {
      const { error } = await supabase.from("sessions").delete().eq("token_hash", tokenHash);
      if (error) console.error("[getSessionUser] Expired session delete failed:", error);
    });
    return null;
  }

  // The untyped client can't infer the embedded relations, so the row shape is stated here.
  // sessions.user_id and users.factory_id are NOT NULL foreign keys, so both rows exist.
  const { factory, ...user } = data.user as unknown as User & { factory: Factory };

  return { user, factory };
}

/**
 * Verifies the caller's session cookie directly against the server-side session store.
 * Never trusts client-provided identity headers.
 */
export async function getAuthSession(req: Request): Promise<SessionData> {
  const token = parseCookie(req.headers.get("cookie") ?? "")[SESSION_COOKIE_NAME];
  const session = token ? await getSessionUser(token) : null;
  if (!session) {
    throw new AuthError("Unauthorized", StatusCodes.UNAUTHORIZED);
  }
  return session;
}

/**
 * Extracts and verifies the current session in Next.js Server Components from the session cookie.
 * Memoized per request, so several components can call it for one lookup.
 */
export const getServerSession = cache(async (): Promise<SessionData | null> => {
  // Request-time only: the expiry check reads the clock. cookies() alone is not enough, because
  // Cache Components can resolve cookies in a runtime prerender where Date.now() still errors.
  await connection();
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  return token ? getSessionUser(token) : null;
});
