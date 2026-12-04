import "server-only";
import { StatusCodes } from "http-status-codes";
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
  const host =
    request.headers.get("x-forwarded-host") ??
    request.headers.get("host") ??
    new URL(request.url).host;
  if (!origin || URL.parse(origin)?.host !== host) {
    throw new ServiceError("Cross-origin request blocked.", StatusCodes.FORBIDDEN);
  }
}
