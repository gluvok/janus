import "server-only";
import crypto from "node:crypto";

/** An admin's password, shown once: one derived from the factory's name could be guessed. */
export function randomPassword(): string {
  return crypto.randomBytes(12).toString("base64url");
}
