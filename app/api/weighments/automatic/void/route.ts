import { handleApiRoute, type ApiContext } from "@/lib/api-handler";
import { voidLimiter } from "@/lib/rate-limit";
import { handleVoidRecord } from "@/lib/void-service";

export const POST = handleApiRoute(async (request: Request, context: ApiContext) => {
  return handleVoidRecord(request, context, {
    rpcName: "void_automatic_weighment",
    idParamName: "p_weighment_id",
    entityLabel: "Weighment",
    successMessage: "Weighment and linked entries marked as void.",
  });
}, voidLimiter);
