import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import { supabase } from "@/lib/supabase";
import { newCenterKeys } from "@/lib/auth";
import { handleAdminApiRoute } from "@/lib/api/admin-route-handler";
import { internalError, PG_UNIQUE_VIOLATION, ServiceError } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/request";
import { countOf } from "@/lib/count-of";
import {
  addCentersRequestSchema,
  centerNames,
  nextCenterNumber,
  type AddedCenters,
} from "@/lib/schemas/onboarding";

/** The unique constraint on a center's name within its factory. */
const CENTER_NAME_CONSTRAINT = "uq_centers_factory_name";

/**
 * Adds centers to an existing factory, numbered after its existing ones. Only the SHA-256
 * digest of each API key is stored, so the raw keys in this response can't be read again.
 * The same form sent again adds nothing: two of its requests at once would both take the next
 * numbers, and a factory can't have two centers of one name.
 */
export const POST = handleAdminApiRoute(async (request: Request) => {
  const {
    factory_id: factoryId,
    centers: centerCount,
    idempotency_key: idempotencyKey,
  } = await parseJson(request, addCentersRequestSchema);

  // The center lookup needs only the id from the body, so both run at once.
  const [{ data: factory, error: factoryError }, { data: existing, error: existingError }] =
    await Promise.all([
      supabase.from("factories").select("id, name").eq("id", factoryId).maybeSingle(),
      supabase
        .from("centers")
        .select("name, idempotency_key")
        .eq("factory_id", factoryId)
        .order("id"),
    ]);
  if (factoryError) {
    internalError("[POST /api/admin/factories/centers] factory lookup failed", factoryError);
  }
  if (!factory) {
    throw new ServiceError("Factory not found.", StatusCodes.NOT_FOUND);
  }
  if (existingError) {
    internalError("[POST /api/admin/factories/centers] center lookup failed", existingError);
  }

  const added = existing.filter((center) => center.idempotency_key === idempotencyKey);
  if (added.length > 0) {
    const message =
      added.length === 1
        ? `An earlier attempt already added “${added[0].name}”. An admin can make its device key on the Centers page.`
        : `An earlier attempt already added “${added[0].name}” to “${added[added.length - 1].name}”. An admin can make their device keys on the Centers page.`;
    return NextResponse.json({ data: null, message });
  }

  const start = nextCenterNumber(existing.map((center) => center.name));
  const centers = newCenterKeys(centerNames(factory.name, centerCount, start));

  // One multi-row insert: either every center is added or none is.
  const { error } = await supabase.from("centers").insert(
    centers.rows.map((row) => ({
      factory_id: factory.id,
      idempotency_key: idempotencyKey,
      ...row,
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
    internalError("[POST /api/admin/factories/centers] insert failed", error);
  }

  const data: AddedCenters = {
    factory: { id: factory.id, name: factory.name },
    centers: centers.plain,
  };
  return NextResponse.json(
    { data, message: `Added ${countOf(centerCount, "center")} to "${factory.name}".` },
    { status: StatusCodes.CREATED },
  );
});
