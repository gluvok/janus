import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { newApiKey, sha256Hex } from "@/lib/auth";
import { FACTORY_SELECT_PROJECTION, type RegeneratedApiKey } from "@/lib/schemas/factory";
import { handleApiRoute, internalError, requireRoles, type ApiContext } from "@/lib/api";
import { PRIVATE_NO_STORE } from "@/lib/api/key-route-handlers";
import { factoryKeyRegenerateLimiter } from "@/lib/rate-limit";
import { RBAC_MATRIX } from "@/lib/rbac";

/**
 * Replaces the factory's own key for /api/v1 and returns the new key, the only time it can be
 * seen: just its digest is stored. The old key stops working as soon as this commits.
 */
export const POST = handleApiRoute(async (_request: Request, context: ApiContext) => {
  requireRoles(context, RBAC_MATRIX.factories.update);

  const apiKey = newApiKey();
  const { data, error } = await supabase
    .from("factories")
    .update({ api_key_hash: sha256Hex(apiKey) })
    .eq("id", context.factory.id)
    .select(FACTORY_SELECT_PROJECTION)
    .single();

  if (error) {
    internalError("[POST /api/factories/api-key] Update failed", error);
  }

  const body: { data: RegeneratedApiKey } = { data: { api_key: apiKey, factory: data } };
  return NextResponse.json(body, { headers: { "Cache-Control": PRIVATE_NO_STORE } });
}, factoryKeyRegenerateLimiter);
