// Factory auth for /api/v1 and x-api-key photo reads: the raw `x-api-key` (64 lowercase hex)
// is SHA-256 hashed and matched against factories.api_key_hash.
import { sha256Hex } from "@/device-ingest/center-auth";
import { ServiceError } from "@/server/http/errors";
import { assertNotBlocked, clientIp, recordFailure } from "@/server/rate-limit/enforce";

const API_KEY = /^[a-f0-9]{64}$/;
const UNAUTHORIZED = 401;

export interface AuthenticatedFactory {
  id: number;
  name: string;
}

/** Authenticates a factory from its `x-api-key` header; throws 401 ServiceError on bad/missing key. */
export async function authenticateFactory(
  db: D1Database,
  header: string | null | undefined,
): Promise<AuthenticatedFactory> {
  const key = header?.trim() ?? "";
  if (!API_KEY.test(key)) {
    throw new ServiceError("Send the factory's API key in the x-api-key header.", UNAUTHORIZED);
  }
  const row = await db
    .prepare("SELECT id, name FROM factories WHERE api_key_hash = ?1")
    .bind(await sha256Hex(key))
    .first<AuthenticatedFactory>();
  if (!row) {
    throw new ServiceError("The API key is not valid.", UNAUTHORIZED);
  }
  return row;
}

/**
 * Checks brute-force limits for `factory_key_fail` before calling `authenticateFactory`.
 * Only 401 failures count against the IP; database failures bubble as 500s without burning budget.
 */
export async function authorizeFactoryByKey(
  db: D1Database,
  request: Request,
): Promise<AuthenticatedFactory | Response> {
  const ip = clientIp(request);
  const blocked = await assertNotBlocked("factory_key_fail", ip);
  if (blocked) return blocked;

  try {
    return await authenticateFactory(db, request.headers.get("x-api-key"));
  } catch (err: unknown) {
    if (err instanceof ServiceError && err.status === UNAUTHORIZED) {
      await recordFailure("factory_key_fail", ip);
    }
    throw err;
  }
}
