import "server-only";
import { StatusCodes } from "http-status-codes";
import { internalError } from "@/lib/api/errors";
import { supabase } from "@/lib/supabase";
import { apiKeySchema } from "@/lib/validation/helpers";
import { AuthError } from "./errors";
import { sha256Hex } from "./hash";

export interface AuthenticatedCenter {
  id: number;
  factory_id: number;
}

export interface AuthenticatedFactory {
  id: number;
  name: string;
}

/** Finds the row whose stored key digest matches the `x-api-key` header (no cookies). */
async function findByApiKey<T>(
  req: Request,
  table: "centers" | "factories",
  columns: string,
  messages: { missing: string; invalid: string },
): Promise<T> {
  const parsed = apiKeySchema.safeParse(req.headers.get("x-api-key"));
  if (!parsed.success) {
    throw new AuthError(messages.missing, StatusCodes.UNAUTHORIZED);
  }

  const { data, error } = await supabase
    .from(table)
    .select(columns)
    .eq("api_key_hash", sha256Hex(parsed.data))
    .maybeSingle();

  if (error) internalError(`[findByApiKey] ${table} lookup failed`, error);
  if (!data) {
    throw new AuthError(messages.invalid, StatusCodes.UNAUTHORIZED);
  }
  return data as T;
}

/** Authenticates a center's weighing hardware. */
export function authenticateCenter(req: Request): Promise<AuthenticatedCenter> {
  return findByApiKey(req, "centers", "id, factory_id", {
    missing: "Unauthorized",
    invalid: "Unauthorized",
  });
}

/** Authenticates a factory's own systems reading its records (/api/v1). */
export function authenticateFactory(req: Request): Promise<AuthenticatedFactory> {
  return findByApiKey(req, "factories", "id, name", {
    missing: "Send the factory's API key in the x-api-key header.",
    invalid: "The API key is not valid.",
  });
}
