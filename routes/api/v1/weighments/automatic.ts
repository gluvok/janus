import { env } from "cloudflare:workers";
import { defineHandler } from "void";
import { db } from "void/db";

import { readRecords, weighmentsList, withFactoryApi } from "@/server/factory-api/read";

/** A factory's automatic weighments, for its own systems: GET with x-api-key. */
export const GET = defineHandler(
  withFactoryApi({ getD1: () => env.DB }, (request, factory) =>
    readRecords(request, db, factory.id, weighmentsList, "automatic"),
  ),
);
