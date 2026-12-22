import { handleFactoryApiRoute } from "@/lib/api/key-route-handlers";
import { weighmentsList, readRecords } from "@/lib/api/factory-api/read";
import { factoryApiLimiter } from "@/lib/rate-limit";

/** A factory's automatic weighments, for the factory's own systems: GET with its x-api-key. See docs/api-v1.md. */
export const GET = handleFactoryApiRoute(
  (request, factory) => readRecords(request, factory.id, weighmentsList, "automatic"),
  factoryApiLimiter,
);
