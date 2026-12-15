import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import { handleApiRoute, parseFormData, parseInput, ServiceError, type ApiContext } from "@/lib/api";
import { slipNameSchema, uploadSlip } from "@/lib/api/slips";
import { slipUploadLimiter } from "@/lib/rate-limit";

/** Stores one printed slip PDF in R2, so it opens under its own file name. */
export const POST = handleApiRoute(async (request: Request, context: ApiContext) => {
  const formData = await parseFormData(request);
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    throw new ServiceError("file is required.", StatusCodes.BAD_REQUEST);
  }
  const name = parseInput(slipNameSchema, formData.get("name"));
  const url = await uploadSlip(context.factory.id, name, file);
  return NextResponse.json({ data: { url } });
}, slipUploadLimiter);
