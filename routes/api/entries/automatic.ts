// GET /api/entries/automatic: the factory's automatic entries list.
// PATCH /api/entries/automatic: correct one entry's plate (it may lose and regain its weighment).
// POST /api/entries/automatic
// A scale reading from a center device (x-api-key). Thin wrapper: the raw D1 binding (for
// batch), the R2 bucket and the rate limiter go to the orchestrator in
// src/device-ingest/ingest.ts.
import { env } from "cloudflare:workers";
import { defineHandler } from "void";
import { db } from "void/db";
import { storage } from "void/storage";

import { handleAutomaticEntry } from "@/device-ingest/ingest";
import { withUser } from "@/server/http/with-user";
import { runList } from "@/server/list/engine";
import { automaticEntriesSource } from "@/server/list/sources/automatic-entries";
import * as limiter from "@/server/rate-limit/enforce";
import { handleAutomaticPlateCorrection } from "@/server/records/plate-correction";

export const GET = defineHandler(
  withUser("read_entries_automatic", (c, user) =>
    runList(db, automaticEntriesSource, new URL(c.req.url).searchParams, user.factoryId),
  ),
);

export const POST = defineHandler((c) =>
  handleAutomaticEntry(c.req.raw, { db: env.DB, storage, limiter }),
);

export const PATCH = defineHandler(
  withUser("plate_correction", (c, user) =>
    handleAutomaticPlateCorrection(env.DB, c.req.raw, user, "entries"),
  ),
);
