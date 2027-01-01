import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import { supabase } from "@/lib/supabase";
import { newApiKey, sha256Hex } from "@/lib/auth";
import { regenerateCenterKeySchema, type RegeneratedCenterKey } from "@/lib/schemas/centers";
import {
  handleApiRoute,
  internalError,
  parseJson,
  requireRoles,
  ServiceError,
  type ApiContext,
} from "@/lib/api";
import { PRIVATE_NO_STORE } from "@/lib/api/key-route-handlers";
import { centerKeyRegenerateLimiter } from "@/lib/rate-limit";
import { RBAC_MATRIX } from "@/lib/rbac";

/**
 * Replaces the key one center's scale uploads with and returns the new key, the only time it can
 * be seen: just its digest is stored. The old key stops working as soon as this commits.
 */
export const POST = handleApiRoute(async (request: Request, context: ApiContext) => {
  requireRoles(context, RBAC_MATRIX.centers.update);

  const { id } = await parseJson(request, regenerateCenterKeySchema);

  const apiKey = newApiKey();
  const { data, error } = await supabase
    .from("centers")
    .update({ api_key_hash: sha256Hex(apiKey) })
    .eq("id", id)
    .eq("factory_id", context.factory.id)
    .select("id")
    .maybeSingle();

  if (error) {
    internalError("[POST /api/centers/api-key] Update failed", error);
  }
  if (!data) {
    throw new ServiceError("Center not found or has been deleted.", StatusCodes.NOT_FOUND);
  }

  const body: { data: RegeneratedCenterKey } = { data: { api_key: apiKey } };
  return NextResponse.json(body, { headers: { "Cache-Control": PRIVATE_NO_STORE } });
}, centerKeyRegenerateLimiter);
