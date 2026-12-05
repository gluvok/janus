import "server-only";
import crypto from "node:crypto";
import { sha256Hex } from "./hash";

/**
 * Checks a password against ADMIN_PANEL_PASSWORD. Digests are compared so the comparison
 * takes the same time whatever was typed. With the variable unset, nothing matches.
 */
export function isAdminPassword(candidate: string | null): boolean {
  const expected = process.env.ADMIN_PANEL_PASSWORD;
  if (!expected || !candidate) return false;
  return crypto.timingSafeEqual(
    Buffer.from(sha256Hex(candidate)),
    Buffer.from(sha256Hex(expected)),
  );
}
