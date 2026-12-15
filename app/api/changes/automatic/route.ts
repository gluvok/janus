import { handleApiRoute, type ApiContext } from "@/lib/api";
import { tableReadLimiters } from "@/lib/rate-limit";
import { executeChangesQuery } from "@/lib/api/query/changes";

export const GET = handleApiRoute(async (request: Request, context: ApiContext) => {
  return executeChangesQuery(request, context.factory.id, "automatic");
}, tableReadLimiters.changesAutomatic);
