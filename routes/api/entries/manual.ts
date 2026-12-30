// GET /api/entries/manual: the factory's manual entries list.
// POST /api/entries/manual: an operator-entered reading with photos (multipart). Thin wrappers:
// the raw D1 binding (for batch) and the R2 bucket go to src/server/records/manual-entry.ts.
import { env } from "cloudflare:workers";
import { defineHandler } from "void";
import { db } from "void/db";
import { storage } from "void/storage";

import { RBAC_MATRIX } from "@/lib/rbac";
import { withUser } from "@/server/http/with-user";
import { runList } from "@/server/list/engine";
import { manualEntriesSource } from "@/server/list/sources/manual-entries";
import { createManualEntry } from "@/server/records/manual-entry";

export const GET = defineHandler(
  withUser("read_entries_manual", (c, user) =>
    runList(db, manualEntriesSource, new URL(c.req.url).searchParams, user.factoryId),
  ),
);

export const POST = defineHandler(
  withUser(
    "manual_entry_create",
    (c, user) => createManualEntry(c.req.raw, { db: env.DB, storage }, user),
    { roles: RBAC_MATRIX.entries.createManual },
  ),
);
