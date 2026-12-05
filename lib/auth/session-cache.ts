import "server-only";
import { LRUCache } from "lru-cache";
import type { User } from "@/lib/schemas/users";
import type { Factory } from "@/lib/schemas/factory";

const SESSION_CACHE_TTL_MS = 60 * 1000;

export interface SessionData {
  user: User;
  factory: Factory;
}

/**
 * Verified sessions, kept in this server process's memory for up to a minute. A user who is
 * deleted or demoted is dropped from it at once here, but another instance of the app keeps
 * its own copy until that minute is up.
 */
const sessionCache = new LRUCache<string, SessionData>({
  max: 5000,
  ttl: SESSION_CACHE_TTL_MS,
});

export function invalidateSessionCache(token: string): void {
  sessionCache.delete(token);
}

export function invalidateAllUserSessionCache(userId: number): void {
  for (const [token, session] of sessionCache.entries()) {
    if (session.user.id === userId) {
      sessionCache.delete(token);
    }
  }
}

export function updateUserSessionCache(userId: number, updatedUser: User): void {
  for (const session of sessionCache.values()) {
    if (session.user.id === userId) {
      session.user = updatedUser;
    }
  }
}

export function updateFactorySessionCache(factoryId: number, updatedFactory: Factory): void {
  for (const session of sessionCache.values()) {
    if (session.factory.id === factoryId) {
      session.factory = updatedFactory;
    }
  }
}

/**
 * The cached session for `token`, or null when it isn't cached or has expired. Each entry's
 * TTL is capped at its session's expiry in `cacheSession`, so the cache drops it in time.
 */
export function readCachedSession(token: string): SessionData | null {
  return sessionCache.get(token) ?? null;
}

/** Caches a verified session for at most a minute, and never past its own expiry. */
export function cacheSession(token: string, data: SessionData, expiresAtMs: number): void {
  const remainingMs = Math.min(SESSION_CACHE_TTL_MS, expiresAtMs - Date.now());
  if (remainingMs > 0) {
    sessionCache.set(token, data, { ttl: remainingMs });
  }
}
