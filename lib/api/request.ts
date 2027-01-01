import "server-only";
import { StatusCodes } from "http-status-codes";
import type * as z from "zod";
import { ServiceError } from "./errors";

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
    throw new ServiceError(
      result.error.issues[0]?.message ?? "Validation failed",
      StatusCodes.BAD_REQUEST,
    );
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

/** A query string as one value per name: a repeated parameter is the caller's mistake. */
export function singleValuedParams(searchParams: URLSearchParams): Record<string, string> {
  const params: Record<string, string> = {};
  for (const [name, value] of searchParams) {
    if (Object.hasOwn(params, name)) {
      throw new ServiceError(
        `${name} was sent more than once: send it once, as a comma-separated list where it takes several values.`,
        StatusCodes.BAD_REQUEST,
      );
    }
    params[name] = value;
  }
  return params;
}

/** Reads a multipart body; a request that isn't multipart is the caller's error (400). */
export async function parseFormData(request: Request): Promise<FormData> {
  const formData = await request.formData().catch(() => null);
  if (!formData) {
    throw new ServiceError("Expected multipart form data.", StatusCodes.BAD_REQUEST);
  }
  return formData;
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Rejects a state-changing request whose Origin is not this site, the check Server Actions get
 * built in. SameSite=lax cookies already stop most cross-site posts; this also covers the
 * multipart routes, which can't rely on the JSON content-type check in parseJsonBody.
 */
export function assertSameOrigin(request: Request): void {
  if (SAFE_METHODS.has(request.method)) return;
  const origin = request.headers.get("origin");
  // A chain of proxies lists every host; the first is the one the browser asked for.
  const host =
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    request.headers.get("host") ||
    new URL(request.url).host;
  if (!origin || URL.parse(origin)?.host !== host) {
    throw new ServiceError("Cross-origin request blocked.", StatusCodes.FORBIDDEN);
  }
}
