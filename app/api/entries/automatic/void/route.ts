import { handleApiRoute, type ApiContext } from "@/lib/api-handler";
import { voidLimiter } from "@/lib/rate-limit";
import { handleVoidRecord } from "@/lib/void-service";

export const POST = handleApiRoute(async (request: Request, context: ApiContext) => {
  return handleVoidRecord(request, context, {
    rpcName: "void_automatic_entry",
    idParamName: "p_entry_id",
    entityLabel: "Entry",
    successMessage: "Entry marked as void.",
  });
}, voidLimiter);
