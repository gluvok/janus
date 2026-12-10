import "server-only";
import { unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import { AuthError } from "@/lib/auth";
import { RateLimitError } from "@/lib/rate-limit";

/** Postgres error codes the routes turn into 409s. */
export const PG_UNIQUE_VIOLATION = "23505";
export const PG_FOREIGN_KEY_VIOLATION = "23503";

export class ServiceError extends Error {
  constructor(
    message: string,
    public statusCode: number,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "ServiceError";
  }
}

/**
 * A failure the client can't act on. toErrorResponse logs it once, with `cause`, and answers a
 * masked 500, so call sites don't log it themselves.
 */
export function internalError(context: string, cause: unknown): never {
  throw new ServiceError(context, StatusCodes.INTERNAL_SERVER_ERROR, { cause });
}

/**
 * A failure a database function raises on purpose: text its message contains, and what the
 * client is told instead.
 */
export type RpcErrorRule = readonly [match: string, message: string, status: StatusCodes];

/** Answers a failed RPC with the first rule its message matches, or a masked 500. */
export function rpcError(
  error: { message: string },
  rules: readonly RpcErrorRule[],
  context: string,
): never {
  const rule = rules.find(([match]) => error.message.includes(match));
  if (rule) throw new ServiceError(rule[1], rule[2]);
  internalError(context, error);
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
