import { env } from "cloudflare:workers";

// Center auth for device ingest: the raw `x-api-key` (64 lowercase hex) is hashed and matched
// against centers.api_key_hash. Neither the key nor its hash is ever logged.
const API_KEY = /^[a-f0-9]{64}$/;

/** Lowercase hex SHA-256 via Web Crypto (no nodejs_compat); same output as scripts/crypto.ts. */
export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** The center owning this `x-api-key` header value, or null. */
export async function authenticateCenter(
  header: string | undefined,
): Promise<{ id: number; factoryId: number } | null> {
  const key = header?.trim() ?? "";
  if (!API_KEY.test(key)) return null;
  const row = await env.DB.prepare("SELECT id, factory_id FROM centers WHERE api_key_hash = ?1")
    .bind(await sha256Hex(key))
    .first<{ id: number; factory_id: number }>();
  return row ? { id: row.id, factoryId: row.factory_id } : null;
}
