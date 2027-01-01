import "server-only";
import crypto from "node:crypto";

/** An admin's password, shown once: one derived from the factory's name could be guessed. */
export function randomPassword(): string {
  let password: string;
  // A spreadsheet reads a leading "-" in the downloaded CSV as a formula.
  do password = crypto.randomBytes(12).toString("base64url");
  while (password.startsWith("-"));
  return password;
}
