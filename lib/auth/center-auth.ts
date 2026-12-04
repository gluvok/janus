import "server-only";
import { StatusCodes } from "http-status-codes";
import { supabase } from "@/lib/supabase";
import { apiKeySchema } from "@/lib/validation/helpers";
import { AuthError } from "./errors";
import { hashSessionToken } from "./hash";

export interface AuthenticatedCenter {
  id: number;
  factory_id: number;
}

/**
 * Authenticates hardware requests by the center's `x-api-key` header (no cookies).
 * Centers store only the SHA-256 hex digest of their key.
 */
export async function authenticateCenter(req: Request): Promise<AuthenticatedCenter> {
  const parsed = apiKeySchema.safeParse(req.headers.get("x-api-key"));
  if (!parsed.success) {
    throw new AuthError("Unauthorized", StatusCodes.UNAUTHORIZED);
  }

  const keyHash = hashSessionToken(parsed.data);
  const { data, error } = await supabase
    .from("centers")
    .select("id, factory_id")
    .eq("api_key_hash", keyHash)
    .maybeSingle();

  if (error) {
    console.error("[authenticateCenter] Lookup failed:", error);
    throw new AuthError("Internal Server Error", StatusCodes.INTERNAL_SERVER_ERROR);
  }
  if (!data) {
    throw new AuthError("Unauthorized", StatusCodes.UNAUTHORIZED);
  }
  return data;
}
