import { handleApiRoute, type ApiContext } from "@/lib/api-handler";
import { executeManualWeighmentsQuery } from "@/lib/weighments-query";

export const GET = handleApiRoute(async (request: Request, context: ApiContext) => {
  return executeManualWeighmentsQuery(request, context.factory.id);
});
