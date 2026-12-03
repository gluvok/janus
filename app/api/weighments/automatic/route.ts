import { handleApiRoute, type ApiContext } from "@/lib/api";
import { plateCorrectionLimiter, tableReadLimiters } from "@/lib/rate-limit";
import { handleAutomaticPlateCorrection } from "@/lib/api/plate-correction";
import { executeAutomaticWeighmentsQuery } from "@/lib/api/query/weighments";

export const GET = handleApiRoute(async (request: Request, context: ApiContext) => {
  return executeAutomaticWeighmentsQuery(request, context.factory.id);
}, tableReadLimiters.weighmentsAutomatic);

export const PATCH = handleApiRoute(
  (request: Request, context: ApiContext) =>
    handleAutomaticPlateCorrection(request, context, "weighments"),
  plateCorrectionLimiter,
);
