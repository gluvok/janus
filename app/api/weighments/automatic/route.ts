import { handleApiRoute, type ApiContext } from "@/lib/api-handler";
import { handleAutomaticPlateCorrection } from "@/lib/api-plate-correction";
import { executeAutomaticWeighmentsQuery } from "@/lib/weighments-query";

export const GET = handleApiRoute(async (request: Request, context: ApiContext) => {
  return executeAutomaticWeighmentsQuery(request, context.factory.id);
});

export const PATCH = handleApiRoute((request: Request, context: ApiContext) =>
  handleAutomaticPlateCorrection(request, context, "weighments"),
);
