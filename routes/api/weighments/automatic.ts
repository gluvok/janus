// GET /api/weighments/automatic: the factory's automatic weighments list.
// PATCH /api/weighments/automatic: correct the plate of both entries of a weighment.
import { env } from "cloudflare:workers";
import { defineHandler } from "void";
import { db } from "void/db";

import { withUser } from "@/server/http/with-user";
import { runList } from "@/server/list/engine";
import { automaticWeighmentsSource } from "@/server/list/sources/automatic-weighments";
import { handleAutomaticPlateCorrection } from "@/server/records/plate-correction";

export const GET = defineHandler(
  withUser("read_weighments_automatic", (c, user) =>
    runList(db, automaticWeighmentsSource, new URL(c.req.url).searchParams, user.factoryId),
  ),
);

export const PATCH = defineHandler(
  withUser("plate_correction", (c, user) =>
    handleAutomaticPlateCorrection(env.DB, c.req.raw, user, "weighments"),
  ),
);
