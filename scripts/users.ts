/** Better Auth user and credential-account rows, so seeded staff can sign in by username. */

import crypto from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import type { Row } from "./sql.ts";

export interface StaffUser {
  username: string;
  name: string;
  role: "admin" | "manager" | "operator";
  factoryId: Row<"user">["factoryId"];
  password: string;
}

/** Same rule as the login form: 6 to 128 characters after trimming. */
export function checkPassword(password: string): string {
  const trimmed = password.trim();
  if (trimmed.length < 6 || trimmed.length > 128) {
    throw new Error("Password must be 6 to 128 characters");
  }
  return trimmed;
}

export async function staffRows(
  users: StaffUser[],
  now = new Date(),
): Promise<{ user: Row<"user">[]; account: Row<"account">[]; ids: Map<string, string> }> {
  const ids = new Map<string, string>();
  const user: Row<"user">[] = [];
  const account: Row<"account">[] = [];
  for (const u of users) {
    const id = crypto.randomUUID();
    ids.set(u.username, id);
    // The username plugin stores and looks up usernames lowercased.
    const username = u.username.toLowerCase();
    user.push({
      id,
      name: u.name,
      // Better Auth requires a unique email; staff never use it.
      email: `${username}@janus.invalid`,
      emailVerified: false,
      createdAt: now,
      updatedAt: now,
      username,
      displayUsername: u.username,
      role: u.role,
      factoryId: u.factoryId,
    });
    account.push({
      id: crypto.randomUUID(),
      accountId: id,
      providerId: "credential",
      userId: id,
      password: await hashPassword(checkPassword(u.password)),
      createdAt: now,
      updatedAt: now,
    });
  }
  return { user, account, ids };
}
