// Ported from the migration's lib/api/request.ts:10-34.
import type * as z from "zod";

import { ServiceError } from "./errors";

const BAD_REQUEST = 400;

/**
 * Reads a JSON body, or null when there is none. Only `application/json` is accepted: a
 * cross-site form can post text/plain with a cookie attached, but not JSON without a preflight.
 */
export async function parseJsonBody(request: Request): Promise<unknown> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("application/json")) return null;
  return request.json().catch(() => null);
}

/** Validates request input; an invalid value is a 400 with the first issue's message. */
export function parseInput<T extends z.ZodType>(schema: T, value: unknown): z.output<T> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new ServiceError(result.error.issues[0]?.message ?? "Validation failed", BAD_REQUEST);
  }
  return result.data;
}

/** Reads a JSON body and validates it, as parseInput does. */
export async function parseJson<T extends z.ZodType>(
  request: Request,
  schema: T,
): Promise<z.output<T>> {
  return parseInput(schema, await parseJsonBody(request));
}
