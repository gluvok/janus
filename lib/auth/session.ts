import "server-only";
import crypto from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { after, connection } from "next/server";
import { parseCookie } from "cookie";
import { StatusCodes } from "http-status-codes";
import { supabase } from "@/lib/supabase";
import type { User } from "@/lib/schemas/users";
import type { Factory } from "@/lib/schemas/factory";
import { SESSION_COOKIE_NAME, SESSION_TTL_SECONDS } from "./cookies";
import { AuthError } from "./errors";
import { sha256Hex } from "./hash";
import { cacheSession, readCachedSession, type SessionData } from "./session-cache";

/**
 * Creates a persistent database session for the given user ID with a 7-day expiration.
 */
export async function createSession(userId: number): Promise<{ token: string; expiresAt: string }> {
  const token = crypto.randomUUID();
  const tokenHash = sha256Hex(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();

  const { error } = await supabase.from("sessions").insert({
    token_hash: tokenHash,
    user_id: userId,
    expires_at: expiresAt,
  });

  if (error) {
    console.error("[createSession] Failed to create session:", error);
    throw new AuthError("Internal Server Error", StatusCodes.INTERNAL_SERVER_ERROR);
  }

  return { token, expiresAt };
}

/**
 * Validates a session token using short-TTL in-memory LRU cache and database verification.
 * Enforces 7-day session expiration.
 */
export async function getSessionUser(token: string): Promise<SessionData | null> {
  const cached = readCachedSession(token);
  if (cached) return cached;

  const tokenHash = sha256Hex(token);

  const { data, error } = await supabase
    .from("sessions")
    .select(`
      id,
      token_hash,
      expires_at,
      created_at,
      user:users!user_id(
        id,
        username,
        name,
        role,
        factory_id,
        created_at,
        updated_at,
        factory:factories!factory_id(
          id,
          name,
          receipt_images_per_row,
          created_at,
          updated_at
        )
      )
    `)
    .eq("token_hash", tokenHash)
    .maybeSingle();

  // A failed lookup says nothing about the session: report it instead of signing the user out.
  if (error) {
    throw new Error(`Session lookup failed: ${error.message}`);
  }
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

  const sessionData: SessionData = { user, factory };
  cacheSession(token, sessionData, expiresAtMs);
  return sessionData;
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
