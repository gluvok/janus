import { handleApiRoute, type ApiContext } from "@/lib/api-handler";
import { executeChangelogsQuery } from "@/lib/changelogs-query";

export const GET = handleApiRoute(async (request: Request, context: ApiContext) => {
  return executeChangelogsQuery(request, context.factory.id, "automatic");
});
