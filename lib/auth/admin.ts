import "server-only";
import crypto from "node:crypto";
import { env } from "@/env";
import { sha256Hex } from "./hash";

/**
 * Checks a password against ADMIN_PANEL_PASSWORD. Digests are compared so the comparison
 * takes the same time whatever was typed.
 */
export function isAdminPassword(candidate: string | null): boolean {
  if (!candidate) return false;
  return crypto.timingSafeEqual(
    Buffer.from(sha256Hex(candidate)),
    Buffer.from(sha256Hex(env.ADMIN_PANEL_PASSWORD)),
  );
}
