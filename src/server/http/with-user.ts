// The session wrapper for staff API routes, in the order of the migration's handleApiRoute
// (lib/api/route-handlers.ts:46-60): session, rate limit, role, handler; throws are enveloped.
// The same-origin check belongs to the route guard middleware. Wrap the result in defineHandler.
import type { CloudContext } from "void";
import { requireAuth } from "void/auth";

import { hasRoleAccess } from "@/lib/rbac";
import type { UserRole } from "@/schemas/users";
import { enforceRateLimit } from "@/server/rate-limit/enforce";
import type { LimiterName } from "@/server/rate-limit/limiters";

import { ServiceError, toErrorResponse } from "./errors";

const UNAUTHORIZED = 401;
const FORBIDDEN = 403;

/** The only session fields a handler sees. */
export interface SessionUser {
  id: string;
  name: string;
  username: string | null;
  role: UserRole;
  factoryId: number;
}

function requireSessionUser(c: CloudContext): SessionUser {
  // The username plugin adds this column, but AuthUser does not carry it (see 01.guard.ts).
  let user: ReturnType<typeof requireAuth> & { username?: string | null };
  try {
    user = requireAuth(c);
  } catch {
    // requireAuth only throws its 401 HTTPException; answer it in our envelope.
    throw new ServiceError("Unauthorized", UNAUTHORIZED);
  }
  const { id, name, username, role, factoryId } = user;
  return { id, name, username: username ?? null, role, factoryId };
}

export function withUser<R>(
  limiter: LimiterName,
  handler: (c: CloudContext, user: SessionUser) => R | Promise<R>,
  options: { roles?: readonly UserRole[] } = {},
): (c: CloudContext) => Promise<R | Response> {
  return async (c) => {
    try {
      const user = requireSessionUser(c);
      const limited = await enforceRateLimit(limiter, user.id);
      if (limited) return limited;
      if (options.roles && !hasRoleAccess(user.role, options.roles)) {
        throw new ServiceError("Forbidden", FORBIDDEN);
      }
      return await handler(c, user);
    } catch (err: unknown) {
      return toErrorResponse(err);
    }
  };
}
