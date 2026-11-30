import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import { type z } from "zod";
import {
  AuthError,
  authenticateCenter,
  getAuthSession,
  type AuthenticatedCenter,
} from "@/lib/auth";
import { hasRoleAccess, RBAC_MATRIX } from "@/lib/rbac";
import type { User, UserRole } from "@/app/users/types";
import type { Factory } from "@/app/settings/types";

export interface ApiContext {
  user: User;
  factory: Factory;
}

export class ServiceError extends Error {
  constructor(
    message: string,
    public statusCode: number,
  ) {
    super(message);
    this.name = "ServiceError";
  }
}

export async function parseJsonBody(request: Request): Promise<unknown> {
  return request.json().catch(() => null);
}

export function requireRoles(context: ApiContext, allowedRoles: readonly UserRole[]): void {
  if (!hasRoleAccess(context.user.role, allowedRoles)) {
    throw new ServiceError("Forbidden", StatusCodes.FORBIDDEN);
  }
}

export function requireAdmin(context: ApiContext): void {
  requireRoles(context, RBAC_MATRIX.users.manage);
}

export function requireManagerOrAdmin(context: ApiContext): void {
  requireRoles(context, RBAC_MATRIX.centers.view);
}

export function validationErrorResponse(error: z.ZodError): NextResponse {
  return NextResponse.json(
    { error: error.issues[0]?.message ?? "Validation failed" },
    { status: StatusCodes.BAD_REQUEST },
  );
}

function toErrorResponse(err: unknown): NextResponse {
  if (err instanceof AuthError || err instanceof ServiceError) {
    if (err.statusCode >= StatusCodes.INTERNAL_SERVER_ERROR) {
      console.error("[API Error]", err);
      return NextResponse.json(
        { error: "Internal Server Error" },
        { status: StatusCodes.INTERNAL_SERVER_ERROR },
      );
    }
    return NextResponse.json({ error: err.message }, { status: err.statusCode });
  }
  console.error("[API Error]", err);
  return NextResponse.json(
    { error: "Internal Server Error" },
    { status: StatusCodes.INTERNAL_SERVER_ERROR },
  );
}

/**
 * Standardized higher-order wrapper for API route handlers.
 * Verifies the caller's session cookie server-side, injects verified ApiContext,
 * and ensures 500 errors never leak internal stack or database details.
 */
export function handleApiRoute(
  handler: (request: Request, context: ApiContext) => Promise<NextResponse>,
): (request: Request) => Promise<NextResponse> {
  return async (request: Request) => {
    try {
      const session = await getAuthSession(request);
      return await handler(request, { user: session.user, factory: session.factory });
    } catch (err: unknown) {
      return toErrorResponse(err);
    }
  };
}

/**
 * Wrapper for hardware (device) routes: authenticates the center via its `x-api-key`
 * header instead of a session cookie, with the same error envelope as handleApiRoute.
 */
export function handleDeviceApiRoute(
  handler: (request: Request, center: AuthenticatedCenter) => Promise<NextResponse>,
): (request: Request) => Promise<NextResponse> {
  return async (request: Request) => {
    try {
      const center = await authenticateCenter(request);
      return await handler(request, center);
    } catch (err: unknown) {
      return toErrorResponse(err);
    }
  };
}
