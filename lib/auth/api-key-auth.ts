import "server-only";
import { internalError } from "@/lib/api/errors";
import type { Factory } from "@/lib/schemas/factory";
import { supabase } from "@/lib/supabase";
import { apiKeySchema } from "@/lib/validation/helpers";
import { AuthError } from "./errors";
import { sha256Hex } from "./hash";

export interface AuthenticatedCenter {
  id: number;
  factory: Pick<Factory, "id" | "name" | "email">;
}

export interface AuthenticatedFactory {
  id: number;
}

/** The stored form of the `x-api-key` header's key, or null when it is missing or malformed. */
export function apiKeyDigest(req: Request): string | null {
  const parsed = apiKeySchema.safeParse(req.headers.get("x-api-key"));
  return parsed.success ? sha256Hex(parsed.data) : null;
}

/** Finds the row whose stored key digest matches the `x-api-key` header (no cookies). */
async function findByApiKey<T>(
  req: Request,
  table: "centers" | "factories",
  columns: string,
  messages: { missing: string; invalid: string },
): Promise<T> {
  const digest = apiKeyDigest(req);
  if (!digest) throw new AuthError(messages.missing);

  const { data, error } = await supabase
    .from(table)
    .select(columns)
    .eq("api_key_hash", digest)
    .maybeSingle();

  if (error) internalError(`[findByApiKey] ${table} lookup failed`, error);
  if (!data) throw new AuthError(messages.invalid);
  return data as T;
}

/** Authenticates a center's weighing hardware. */
export function authenticateCenter(req: Request): Promise<AuthenticatedCenter> {
  return findByApiKey(req, "centers", "id, factory:factories!factory_id(id, name, email)", {
    missing: "Unauthorized",
    invalid: "Unauthorized",
  });
}

/** Authenticates a factory's own systems reading its records (/api/v1). */
export function authenticateFactory(req: Request): Promise<AuthenticatedFactory> {
  return findByApiKey(req, "factories", "id", {
    missing: "Send the factory's API key in the x-api-key header.",
    invalid: "The API key is not valid.",
  });
}
