import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import { supabase } from "@/lib/supabase";
import { newApiKey, sha256Hex } from "@/lib/auth";
import { handleAdminApiRoute } from "@/lib/api/admin-route-handler";
import { internalError, ServiceError } from "@/lib/api/errors";
import { PRIVATE_NO_STORE } from "@/lib/api/key-route-handlers";
import { parseJson } from "@/lib/api/request";
import { issueFactoryKeySchema, type IssuedFactoryKey } from "@/lib/schemas/onboarding";

/**
 * Replaces a factory's key for /api/v1 and returns the new key this once, for a factory whose
 * first keys were never received. The old key stops working as soon as this commits.
 */
export const POST = handleAdminApiRoute(async (request: Request) => {
  const { factory_id: factoryId } = await parseJson(request, issueFactoryKeySchema);

  const apiKey = newApiKey();
  const { data: factory, error } = await supabase
    .from("factories")
    .update({ api_key_hash: sha256Hex(apiKey) })
    .eq("id", factoryId)
    .select("name")
    .maybeSingle();

  if (error) {
    internalError("[POST /api/admin/factories/api-key] update failed", error);
  }
  if (!factory) {
    throw new ServiceError("Factory not found.", StatusCodes.NOT_FOUND);
  }

  const data: IssuedFactoryKey = { api_key: apiKey };
  return NextResponse.json(
    { data, message: `“${factory.name}” has a new API key.` },
    { headers: { "Cache-Control": PRIVATE_NO_STORE } },
  );
});
