import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import { supabase } from "@/lib/supabase";
import { newApiKey, sha256Hex } from "@/lib/auth";
import {
  handleAdminApiRoute,
  internalError,
  parseJson,
  PG_UNIQUE_VIOLATION,
  ServiceError,
} from "@/lib/api";
import {
  addCentersSchema,
  centerNames,
  nextCenterNumber,
  type AddedCenters,
} from "@/lib/schemas/onboarding";

/** The unique constraint on a center's name within its factory. */
const CENTER_NAME_CONSTRAINT = "uq_centers_factory_name";

/**
 * Adds centers to an existing factory, numbered after its existing ones. Only the SHA-256
 * digest of each API key is stored, so the raw keys in this response can't be read again.
 */
export const POST = handleAdminApiRoute(async (request: Request) => {
  const { factory_id: factoryId, centers: centerCount } = await parseJson(
    request,
    addCentersSchema,
  );

  const { data: factory, error: factoryError } = await supabase
    .from("factories")
    .select("id, name")
    .eq("id", factoryId)
    .maybeSingle();
  if (factoryError) {
    internalError(
      "[POST /api/quiet-harbor-gate/factories/centers] factory lookup failed",
      factoryError,
    );
  }
  if (!factory) {
    throw new ServiceError("Factory not found.", StatusCodes.NOT_FOUND);
  }

  const { data: existing, error: existingError } = await supabase
    .from("centers")
    .select("name")
    .eq("factory_id", factory.id);
  if (existingError) {
    internalError(
      "[POST /api/quiet-harbor-gate/factories/centers] center lookup failed",
      existingError,
    );
  }

  const start = nextCenterNumber(
    factory.name,
    existing.map((center) => center.name),
  );
  const centers = centerNames(factory.name, centerCount, start).map((name) => ({
    name,
    api_key: newApiKey(),
  }));

  // One multi-row insert: either every center is added or none is.
  const { error } = await supabase.from("centers").insert(
    centers.map((center) => ({
      factory_id: factory.id,
      name: center.name,
      api_key_hash: sha256Hex(center.api_key),
    })),
  );

  if (error) {
    if (error.code === PG_UNIQUE_VIOLATION && error.message.includes(CENTER_NAME_CONSTRAINT)) {
      // Someone else added centers to this factory at the same moment.
      throw new ServiceError(
        "The factory's centers changed while adding. Try again.",
        StatusCodes.CONFLICT,
      );
    }
    internalError("[POST /api/quiet-harbor-gate/factories/centers] insert failed", error);
  }

  const data: AddedCenters = { factory: { id: factory.id, name: factory.name }, centers };
  return NextResponse.json(
    { data, message: `Added ${centerCount} center(s) to "${factory.name}".` },
    { status: StatusCodes.CREATED },
  );
});
