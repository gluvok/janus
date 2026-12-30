// The onboarding panel's password and its wrapper, in the order of the migration's
// handleAdminApiRoute (lib/api/route-handlers.ts:95-114). The same-origin check belongs to the
// route guard middleware. Neither the password nor its digest is ever logged.
import { constantTimeEqual } from "better-auth/crypto";
import type { CloudContext } from "void";
import { env } from "void/env";

import { sha256Hex } from "@/device-ingest/center-auth";
import { ServiceError, toErrorResponse } from "@/server/http/errors";
import {
  assertNotBlocked,
  clearFailures,
  clientIp,
  enforceRateLimit,
  recordFailure,
} from "@/server/rate-limit/enforce";

const FORBIDDEN = 403;

/** Panel answers carry the password check and, on factories, raw keys: never cache them. */
export const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Checks a value against ADMIN_PANEL_PASSWORD. Digests are compared so the comparison takes
 * the same time whatever was typed, and whatever its length.
 */
export async function isAdminPassword(value: string | null | undefined): Promise<boolean> {
  // `.void/env.d.ts` types the env, but the root tsconfig's `files` leaves it out; this check
  // also keeps the panel shut if the value is ever missing.
  const configured = env.ADMIN_PANEL_PASSWORD;
  if (!value || typeof configured !== "string" || configured === "") return false;
  const [given, expected] = await Promise.all([sha256Hex(value), sha256Hex(configured)]);
  return constantTimeEqual(given, expected);
}

/**
 * There is no session: each request carries the panel password in `x-admin-password`. Each
 * address gets 5 requests a minute and is blocked after 5 wrong passwords in 15 minutes. A wrong
 * password is a 403, because the browser treats a 401 as an expired session. Wrap the result in
 * defineHandler.
 */
export function withAdminPanel<R>(
  handler: (c: CloudContext) => R | Promise<R>,
): (c: CloudContext) => Promise<R | Response> {
  return async (c) => {
    try {
      const ip = clientIp(c.req.raw);
      const limited =
        (await enforceRateLimit("admin_panel", ip)) ??
        (await assertNotBlocked("admin_password_fail", ip));
      if (limited) return limited;
      // F12 (accepted): two wrong guesses can both pass the peek before either is recorded. The
      // admin_panel limit above (5 a minute per address) bounds how far that race goes.
      if (!(await isAdminPassword(c.req.raw.headers.get("x-admin-password")))) {
        await recordFailure("admin_password_fail", ip);
        throw new ServiceError("Wrong password.", FORBIDDEN);
      }
      await clearFailures("admin_password_fail", ip);
      return await handler(c);
    } catch (err: unknown) {
      return toErrorResponse(err);
    }
  };
}
