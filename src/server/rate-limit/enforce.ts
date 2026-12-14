import { RateLimit } from "../../../durable-objects/rate-limit";
import { LIMITERS, type LimiterName } from "./limiters";
import { retryAfterSeconds } from "./window";

/** The caller's address as Cloudflare saw it; never x-forwarded-for, which any client can send. */
export function clientIp(request: Request): string {
  return request.headers.get("CF-Connecting-IP") ?? "unknown";
}

/** 429 with the same `{ error }` body as other errors, plus Retry-After in seconds. */
export function rateLimitResponse(retryAfterMs: number): Response {
  const seconds = retryAfterSeconds(retryAfterMs);
  return Response.json(
    { error: `Too many requests. Try again in ${seconds} seconds.` },
    { status: 429, headers: { "Retry-After": String(seconds) } },
  );
}

/**
 * Spends one request for `key`; resolves to a 429 response once the limit is reached, else null.
 * Fails open: a limiter outage never fails the request.
 */
export async function enforceRateLimit(name: LimiterName, key: string): Promise<Response | null> {
  const { points, windowMs } = LIMITERS[name];
  try {
    const res = await RateLimit.get(`${name}:${key}`).hit(points, windowMs);
    return res.ok ? null : rateLimitResponse(res.retryAfterMs);
  } catch (err: unknown) {
    console.error(`rate-limit: ${name} unavailable`, err);
    return null;
  }
}
