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
import { manualWeighmentCreateLimiter, tableReadLimiters } from "@/lib/rate-limit";
import { getFormFiles, removeEntryImages, withUploadedImages } from "@/lib/api/entry-images";
import { manualWeighmentResultSchema, parseRpcResult } from "@/lib/api/rpc-results";
import { scheduleManualWeighmentEmail } from "@/lib/email/notifications";
import { RBAC_MATRIX } from "@/lib/rbac";
import { supabase } from "@/lib/supabase";
import { executeWeighmentsQuery } from "@/lib/api/query/weighments";
import { createManualWeighmentSchema, keptOpenEntryIdSchema } from "@/lib/schemas/weighments";
import { formIdempotencyKeySchema } from "@/lib/validation/helpers";

export const GET = handleApiRoute(async (request: Request, context: ApiContext) => {
  return executeWeighmentsQuery(request, context.factory.id, "manual");
}, tableReadLimiters.weighmentsManual);

export const POST = handleApiRoute(async (request: Request, context: ApiContext) => {
  requireRoles(context, RBAC_MATRIX.weighments.createManual);

  const formData = await parseFormData(request);

  const input = parseInput(createManualWeighmentSchema, {
    vehicle_number: formData.get("vehicle_number"),
    in_center_id: Number(formData.get("in_center_id")),
    out_center_id: Number(formData.get("out_center_id")),
    in_weight: Number(formData.get("in_weight")),
    out_weight: Number(formData.get("out_weight")),
    in_images: getFormFiles(formData, "in_images"),
    out_images: getFormFiles(formData, "out_images"),
  });
  const idempotencyKey = parseInput(formIdempotencyKeySchema, formData.get("idempotency_key"));
  const keptOpenEntryId = parseInput(
    keptOpenEntryIdSchema,
    formData.get("kept_open_entry_id") ?? undefined,
  );

  const { vehicle_number, in_center_id, out_center_id, in_weight, out_weight } = input;
  return withUploadedImages(
    context.factory.id,
    [input.in_images, input.out_images],
    async ([inImageUrls, outImageUrls]) => {
      const { data, error } = await supabase.rpc("create_manual_weighment", {
        p_factory_id: context.factory.id,
        p_creator_id: context.user.id,
        p_vehicle_number: vehicle_number,
        p_in_center_id: in_center_id,
        p_out_center_id: out_center_id,
        p_in_weight: in_weight,
        p_out_weight: out_weight,
        p_in_images: inImageUrls,
        p_out_images: outImageUrls,
        p_idempotency_key: idempotencyKey,
        p_kept_open_entry_id: keptOpenEntryId,
      });

      if (error) {
        rpcError(
          error,
          [
            CENTER_NOT_FOUND_RULE,
            [
              "Duplicate weighment",
              "This weighment was already recorded a moment ago. Refresh the table to see it.",
              StatusCodes.CONFLICT,
            ],
            [
              "Idempotency key conflict",
              `Weighment #${error.details} was already saved with the earlier values. Have it voided, then add the corrected weighment.`,
              StatusCodes.CONFLICT,
            ],
          ],
          "[POST /api/weighments/manual] RPC failed",
        );
      }

      const result = parseRpcResult(
        manualWeighmentResultSchema,
        data,
        "[POST /api/weighments/manual] RPC",
      );
      if ("open_entry_id" in result) {
        after(() => removeEntryImages([...inImageUrls, ...outImageUrls]));
        return NextResponse.json(
          {
            error: `Entry #${result.open_entry_id} is still unpaired. Add its Out reading in Entries, or add this again to save it anyway.`,
            open_entry_id: result.open_entry_id,
          },
          { status: StatusCodes.CONFLICT },
        );
      }

      const { created, ...weighment } = result;
      if (!created) {
        // the weighment keeps the photos sent with it first
        after(() => removeEntryImages([...inImageUrls, ...outImageUrls]));
      } else {
        scheduleManualWeighmentEmail({
          factory: context.factory,
          weighmentId: weighment.weighment_id,
        });
      }

      return NextResponse.json(
        {
          data: { ...weighment, created },
          message: created
            ? "Manual weighment recorded successfully."
            : "Manual weighment already recorded.",
        },
        { status: created ? StatusCodes.CREATED : StatusCodes.OK },
      );
    },
  );
}, manualWeighmentCreateLimiter);
