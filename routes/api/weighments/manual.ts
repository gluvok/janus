// GET /api/weighments/manual: the factory's manual weighments list.
// POST /api/weighments/manual: an operator-entered in and out reading with photos (multipart).
// Thin wrappers: the raw D1 binding (for batch) and the R2 bucket go to
// src/server/records/manual-weighment.ts.
import { env } from "cloudflare:workers";
import { defineHandler } from "void";
import { db } from "void/db";
import { storage } from "void/storage";

import { RBAC_MATRIX } from "@/lib/rbac";
import { withUser } from "@/server/http/with-user";
import { runList } from "@/server/list/engine";
import { manualWeighmentsSource } from "@/server/list/sources/manual-weighments";
import { createManualWeighment } from "@/server/records/manual-weighment";

export const GET = defineHandler(
  withUser("read_weighments_manual", (c, user) =>
    runList(db, manualWeighmentsSource, new URL(c.req.url).searchParams, user.factoryId),
  ),
);

export const POST = defineHandler(
  withUser(
    "manual_weighment_create",
    (c, user) => createManualWeighment(c.req.raw, { db: env.DB, storage }, user),
    { roles: RBAC_MATRIX.weighments.createManual },
  ),
);
