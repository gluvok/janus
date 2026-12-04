import "server-only";
import { LRUCache } from "lru-cache";
import type { User } from "@/lib/schemas/users";
import type { Factory } from "@/lib/schemas/factory";

const SESSION_CACHE_TTL_MS = 60 * 1000;

export interface SessionData {
  user: User;
  factory: Factory;
}

interface CachedSessionEntry {
  data: SessionData;
  expiresAtMs: number;
}

/**
 * Verified sessions, kept in this server process's memory for up to a minute. A user who is
 * deleted or demoted is dropped from it at once here, but another instance of the app keeps
 * its own copy until that minute is up.
 */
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

/** The cached session for `token`, or null when it isn't cached or has expired. */
export function readCachedSession(token: string): SessionData | null {
  const cached = sessionCache.get(token);
  if (!cached) return null;
  if (Date.now() < cached.expiresAtMs) return cached.data;
  sessionCache.delete(token);
  return null;
}

/** Caches a verified session for at most a minute, and never past its own expiry. */
export function cacheSession(token: string, data: SessionData, expiresAtMs: number): void {
  const remainingMs = Math.min(SESSION_CACHE_TTL_MS, expiresAtMs - Date.now());
  if (remainingMs > 0) {
    sessionCache.set(token, { data, expiresAtMs }, { ttl: remainingMs });
  }
}
