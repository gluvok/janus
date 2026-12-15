import { handleApiRoute, type ApiContext } from "@/lib/api";
import { tableReadLimiters } from "@/lib/rate-limit";
import { executeChangelogsQuery } from "@/lib/api/query/changelogs";

export const GET = handleApiRoute(async (request: Request, context: ApiContext) => {
  return executeChangelogsQuery(request, context.factory.id, "automatic");
}, tableReadLimiters.changelogsAutomatic);
