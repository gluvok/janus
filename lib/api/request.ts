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
