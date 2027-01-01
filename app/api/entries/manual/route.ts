import { executeEntriesQuery } from "@/lib/api/query/entries";
import { after, NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import {
  CENTER_NOT_FOUND_RULE,
  handleApiRoute,
  parseFormData,
  parseInput,
  requireRoles,
  rpcError,
  type ApiContext,
} from "@/lib/api";
import { manualEntryCreateLimiter, tableReadLimiters } from "@/lib/rate-limit";
import { getFormFiles, removeEntryImages, withUploadedImages } from "@/lib/api/entry-images";
import { entryResultSchema, parseRpcResult } from "@/lib/api/rpc-results";
import { scheduleEntryCreatedEmail } from "@/lib/email/notifications";
import { RBAC_MATRIX } from "@/lib/rbac";
import { supabase } from "@/lib/supabase";
import { createManualEntrySchema } from "@/lib/schemas/entries";
import { formIdempotencyKeySchema } from "@/lib/validation/helpers";

export const GET = handleApiRoute(async (request: Request, context: ApiContext) => {
  return executeEntriesQuery(request, context.factory.id, "manual");
}, tableReadLimiters.entriesManual);

export const POST = handleApiRoute(async (request: Request, context: ApiContext) => {
  requireRoles(context, RBAC_MATRIX.entries.createManual);

  const formData = await parseFormData(request);

  const { vehicle_number, center_id, weight, images } = parseInput(createManualEntrySchema, {
    vehicle_number: formData.get("vehicle_number"),
    center_id: Number(formData.get("center_id")),
    weight: Number(formData.get("weight")),
    images: getFormFiles(formData, "images"),
  });
  const idempotencyKey = parseInput(formIdempotencyKeySchema, formData.get("idempotency_key"));

  return withUploadedImages(context.factory.id, [images], async ([imageUrls]) => {
    const { data, error } = await supabase.rpc("create_manual_entry", {
      p_factory_id: context.factory.id,
      p_creator_id: context.user.id,
      p_center_id: center_id,
      p_vehicle_number: vehicle_number,
      p_weight: weight,
      p_images: imageUrls,
      p_idempotency_key: idempotencyKey,
    });

    if (error) {
      rpcError(
        error,
        [
          CENTER_NOT_FOUND_RULE,
          [
            "Duplicate entry",
            "This reading was already recorded a moment ago. Refresh the table to see it.",
            StatusCodes.CONFLICT,
          ],
          [
            "Idempotency key conflict",
            // A corrected reading added next to the wrong one would pair with it.
            `Entry #${error.details} was already saved with the earlier values. Have it voided before adding the corrected reading.`,
            StatusCodes.CONFLICT,
          ],
        ],
        "[POST /api/entries/manual] RPC failed",
      );
    }

    const { created, ...entry } = parseRpcResult(
      entryResultSchema,
      data,
      "[POST /api/entries/manual] RPC",
    );
    if (!created) {
      after(() => removeEntryImages(imageUrls)); // the entry keeps the photos sent with it first
    } else {
      scheduleEntryCreatedEmail({
        factory: context.factory,
        mode: "manual",
        entryId: entry.entry_id,
      });
    }

    return NextResponse.json(
      {
        data: { ...entry, created },
        message: created ? "Manual entry recorded successfully." : "Manual entry already recorded.",
      },
      { status: created ? StatusCodes.CREATED : StatusCodes.OK },
    );
  });
}, manualEntryCreateLimiter);
