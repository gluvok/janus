import "server-only";
import { StatusCodes } from "http-status-codes";
import { supabase } from "@/lib/supabase";
import { apiKeySchema } from "@/lib/validation/helpers";
import { AuthError } from "./errors";
import { sha256Hex } from "./hash";

export interface AuthenticatedFactory {
  id: number;
  name: string;
}

/**
 * Authenticates a factory's own systems by the factory's `x-api-key` header (no cookies).
 * Factories store only the SHA-256 hex digest of their key.
 */
export async function authenticateFactory(req: Request): Promise<AuthenticatedFactory> {
  const parsed = apiKeySchema.safeParse(req.headers.get("x-api-key"));
  if (!parsed.success) {
    throw new AuthError(
      "Send the factory's API key in the x-api-key header.",
      StatusCodes.UNAUTHORIZED,
    );
  }

  const keyHash = sha256Hex(parsed.data);
  const { data, error } = await supabase
    .from("factories")
    .select("id, name")
    .eq("api_key_hash", keyHash)
    .maybeSingle();

  if (error) {
    console.error("[authenticateFactory] Lookup failed:", error);
    throw new AuthError("Internal Server Error", StatusCodes.INTERNAL_SERVER_ERROR);
  }
  if (!data) {
    throw new AuthError("The API key is not valid.", StatusCodes.UNAUTHORIZED);
  }
  return data;
}
