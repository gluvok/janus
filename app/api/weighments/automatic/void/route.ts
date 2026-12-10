import { handleApiRoute, type ApiContext } from "@/lib/api";
import { voidLimiter } from "@/lib/rate-limit";
import { handleVoidRecord } from "@/lib/api/void-service";

export const POST = handleApiRoute(
  (request: Request, context: ApiContext) =>
    handleVoidRecord(request, context, "weighments", "automatic"),
  voidLimiter,
);
