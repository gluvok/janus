import crypto from "node:crypto";
import { cookies } from "next/headers";
import { StatusCodes } from "http-status-codes";
import { LRUCache } from "lru-cache";
import { supabase } from "@/lib/supabase";
import { apiKeySchema } from "@/lib/validation/helpers";
import { type User } from "@/app/users/types";
import { type Factory } from "@/app/settings/types";

export const SESSION_COOKIE_NAME = "mesto_session";
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;
export const SESSION_TTL_MS = SESSION_TTL_SECONDS * 1000;
const SESSION_CACHE_TTL_MS = 60 * 1000;

export function hashSessionToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export interface SessionData {
  user: User;
  factory: Factory;
}

interface CachedSessionEntry {
  data: SessionData;
  expiresAtMs: number;
}

const sessionCache = new LRUCache<string, CachedSessionEntry>({
  max: 5000,
  ttl: SESSION_CACHE_TTL_MS,
});

export function invalidateSessionCache(token: string): void {
  sessionCache.delete(token);
}

export function invalidateAllUserSessionCache(userId: number): void {
  for (const [token, entry] of sessionCache.entries()) {
    if (entry.data.user.id === userId) {
      sessionCache.delete(token);
    }
  }
}

export function updateUserSessionCache(userId: number, updatedUser: User): void {
  for (const [, entry] of sessionCache.entries()) {
    if (entry.data.user.id === userId) {
      entry.data.user = updatedUser;
    }
  }
}

export function updateFactorySessionCache(factoryId: number, updatedFactory: Factory): void {
  for (const [, entry] of sessionCache.entries()) {
    if (entry.data.factory.id === factoryId) {
      entry.data.factory = updatedFactory;
    }
  }
}

export function getSessionCookieOptions(expiresAt: string) {
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
    expires: new Date(expiresAt),
  };
}

export class AuthError extends Error {
  statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = "AuthError";
    this.statusCode = statusCode;
  }
}

/**
 * Creates a persistent database session for the given user ID with a 7-day expiration.
 */
export async function createSession(userId: number): Promise<{ token: string; expiresAt: string }> {
  const token = crypto.randomUUID();
  const tokenHash = hashSessionToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();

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
 * Enforces 7-day session expiration and filters out soft-deleted users.
 */
export async function getSessionUser(token: string): Promise<SessionData | null> {
  if (!token) return null;

  const cached = sessionCache.get(token);
  if (cached) {
    if (Date.now() < cached.expiresAtMs) {
      return cached.data;
    }
    sessionCache.delete(token);
  }

  const tokenHash = hashSessionToken(token);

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
        deleted_at,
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

  if (error || !data || !data.user) {
    return null;
  }

  const expiresAtMs = new Date(data.expires_at).getTime();
  if (!Number.isFinite(expiresAtMs) || expiresAtMs <= Date.now()) {
    await supabase.from("sessions").delete().eq("token_hash", tokenHash);
    return null;
  }

  const rawUser = data.user as unknown as {
    id: number;
    username: string;
    name: string;
    role: User["role"];
    factory_id: number;
    deleted_at: string | null;
    created_at: string;
    updated_at: string;
    factory: Factory | null;
  };

  if (rawUser.deleted_at !== null || !rawUser.factory) {
    return null;
  }

  const user: User = {
    id: rawUser.id,
    username: rawUser.username,
    name: rawUser.name,
    role: rawUser.role,
    factory_id: rawUser.factory_id,
    created_at: rawUser.created_at,
    updated_at: rawUser.updated_at,
  };

  const sessionData: SessionData = { user, factory: rawUser.factory };
  const remainingMs = Math.min(SESSION_CACHE_TTL_MS, expiresAtMs - Date.now());
  if (remainingMs > 0) {
    sessionCache.set(token, { data: sessionData, expiresAtMs }, { ttl: remainingMs });
  }

  return sessionData;
}

function parseCookieFromHeader(cookieHeader: string | null, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const eqIdx = part.indexOf("=");
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key === name) {
      const val = part.slice(eqIdx + 1).trim();
      try {
        return decodeURIComponent(val);
      } catch {
        return val;
      }
    }
  }
  return undefined;
}

async function extractSessionToken(req: Request): Promise<string | undefined> {
  const fromHeader = parseCookieFromHeader(req.headers.get("cookie"), SESSION_COOKIE_NAME);
  if (fromHeader) return fromHeader;

  try {
    const cookieStore = await cookies();
    return cookieStore.get(SESSION_COOKIE_NAME)?.value;
  } catch {
    return undefined;
  }
}

/**
 * Verifies the caller's session cookie directly against the server-side session store.
 * Never trusts client-provided identity headers.
 */
export async function getAuthSession(req: Request): Promise<SessionData> {
  const token = await extractSessionToken(req);
  const session = token ? await getSessionUser(token) : null;
  if (!session) {
    throw new AuthError("Unauthorized", StatusCodes.UNAUTHORIZED);
  }
  return session;
}

export interface AuthenticatedCenter {
  id: number;
  factory_id: number;
}

/**
 * Authenticates hardware requests by the center's `x-api-key` header (no cookies).
 * Centers store only the SHA-256 hex digest of their key.
 */
export async function authenticateCenter(req: Request): Promise<AuthenticatedCenter> {
  const parsed = apiKeySchema.safeParse(req.headers.get("x-api-key"));
  if (!parsed.success) {
    throw new AuthError("Unauthorized", StatusCodes.UNAUTHORIZED);
  }

  const keyHash = crypto.createHash("sha256").update(parsed.data).digest("hex");
  const { data, error } = await supabase
    .from("centers")
    .select("id, factory_id")
    .eq("api_key", keyHash)
    .maybeSingle();

  if (error) {
    console.error("[authenticateCenter] Lookup failed:", error);
    throw new AuthError("Internal Server Error", StatusCodes.INTERNAL_SERVER_ERROR);
  }
  if (!data) {
    throw new AuthError("Unauthorized", StatusCodes.UNAUTHORIZED);
  }
  return data;
}

export async function getAuthUser(req: Request): Promise<User> {
  return (await getAuthSession(req)).user;
}

export async function getAuthFactory(req: Request): Promise<Factory> {
  return (await getAuthSession(req)).factory;
}

/**
 * Extracts and verifies the current session in Next.js Server Components from the session cookie.
 */
export async function getServerSession(): Promise<SessionData | null> {
  let token: string | undefined;
  try {
    const cookieStore = await cookies();
    token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  } catch {
    return null;
  }

  if (!token) return null;
  return getSessionUser(token);
}

/**
 * Asserts an authenticated user session in Server Components, throwing AuthError (401) if invalid or expired.
 */
export async function requireServerSession(): Promise<SessionData> {
  const session = await getServerSession();
  if (!session) {
    throw new AuthError("Unauthorized. Please log in again.", StatusCodes.UNAUTHORIZED);
  }
  return session;
}
