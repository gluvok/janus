// POST /api/entries/automatic
// A scale reading from a center device (x-api-key). Thin wrapper: the raw D1 binding (for
// batch), the R2 bucket and the rate limiter go to the orchestrator in
// src/device-ingest/ingest.ts.
import { env } from "cloudflare:workers";
import { defineHandler } from "void";
import { storage } from "void/storage";

import { handleAutomaticEntry } from "@/device-ingest/ingest";
import * as limiter from "@/server/rate-limit/enforce";

export const POST = defineHandler((c) =>
  handleAutomaticEntry(c.req.raw, { db: env.DB, storage, limiter }),
);
