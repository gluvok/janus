import "server-only";
import crypto from "node:crypto";

function digest(value: string): Buffer {
  return crypto.createHash("sha256").update(value).digest();
}

/**
 * Checks a password against ADMIN_PANEL_PASSWORD. Digests are compared so the comparison
 * takes the same time whatever was typed. With the variable unset, nothing matches.
 */
export function isAdminPassword(candidate: string | null): boolean {
  const expected = process.env.ADMIN_PANEL_PASSWORD;
  if (!expected || !candidate) return false;
  return crypto.timingSafeEqual(digest(candidate), digest(expected));
}
