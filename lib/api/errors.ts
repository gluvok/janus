import "server-only";
import { unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import type * as z from "zod";
import { AuthError } from "@/lib/auth";
import { RateLimitError } from "@/lib/rate-limit";

/** Postgres error codes the routes turn into 409s. */
export const PG_UNIQUE_VIOLATION = "23505";
export const PG_FOREIGN_KEY_VIOLATION = "23503";

export class ServiceError extends Error {
  constructor(
    message: string,
    public statusCode: number,
  ) {
    super(message);
    this.name = "ServiceError";
  }
}
export function validationErrorResponse(error: z.ZodError): NextResponse {
  return NextResponse.json(
    { error: error.issues[0]?.message ?? "Validation failed" },
    { status: StatusCodes.BAD_REQUEST },
  );
}

export function toErrorResponse(err: unknown): NextResponse {
  // Let Next's own control-flow errors (e.g. the build-time prerender bailout) through.
  unstable_rethrow(err);
  if (err instanceof RateLimitError) {
    return rateLimitResponse(err);
  }
  const isKnown = err instanceof AuthError || err instanceof ServiceError;
  if (isKnown && err.statusCode < StatusCodes.INTERNAL_SERVER_ERROR) {
    return NextResponse.json({ error: err.message }, { status: err.statusCode });
  }
  console.error("[API Error]", err);
  return NextResponse.json(
    { error: "Internal Server Error" },
    { status: StatusCodes.INTERNAL_SERVER_ERROR },
  );
}

/** 429 with the same `{ error }` body as other errors, plus Retry-After in seconds. */
export function rateLimitResponse(err: RateLimitError): NextResponse {
  return NextResponse.json(
    { error: err.message },
    {
      status: err.statusCode,
      headers: { "Retry-After": String(err.retryAfterSeconds) },
    },
  );
}
