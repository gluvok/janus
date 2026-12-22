import "server-only";
import { unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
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

export const recordNotFoundRule = (label: "Entry" | "Weighment"): RpcErrorRule => [
  `${label} not found`,
  `${label} not found.`,
  StatusCodes.NOT_FOUND,
];

export const CONCURRENT_CHANGE_RULE: RpcErrorRule = [
  "Record was changed by another request",
  "This record was changed by someone else. Refresh and try again.",
  StatusCodes.CONFLICT,
];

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

interface ErrorReply {
  status: number;
  message: string;
  headers?: Record<string, string>;
}

/** What the client is told about `err`. Anything unexpected is logged here and masked as a 500. */
export function describeError(err: unknown): ErrorReply {
  // Let Next's own control-flow errors (e.g. the build-time prerender bailout) through.
  unstable_rethrow(err);
  if (err instanceof RateLimitError) {
    return {
      status: err.statusCode,
      message: err.message,
      headers: { "Retry-After": String(err.retryAfterSeconds) },
    };
  }
  if (err instanceof ServiceError && err.statusCode < StatusCodes.INTERNAL_SERVER_ERROR) {
    return { status: err.statusCode, message: err.message };
  }
  console.error("[API Error]", err);
  return { status: StatusCodes.INTERNAL_SERVER_ERROR, message: "Internal Server Error" };
}

export function toErrorResponse(err: unknown): NextResponse {
  const { status, message, headers } = describeError(err);
  return NextResponse.json({ error: message }, { status, headers });
}
