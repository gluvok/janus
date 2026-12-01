import { handleApiRoute, type ApiContext } from "@/lib/api-handler";
import { tableReadLimiters } from "@/lib/rate-limit";
import { executeChangelogsQuery } from "@/lib/changelogs-query";

export const GET = handleApiRoute(async (request: Request, context: ApiContext) => {
  return executeChangelogsQuery(request, context.factory.id, "automatic");
}, tableReadLimiters.changelogsAutomatic);
