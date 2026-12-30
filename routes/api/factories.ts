// GET /api/factories: the signed-in user's factory.
// PATCH /api/factories: an admin renames it or sets its receipt images per row.
// Projection and shapes follow MIG/app/api/factories/route.ts:8-29 and lib/schemas/factory.ts.
import { factories } from "@schema";
import { nowIso } from "../../db/schema/columns.ts";
import { defineHandler } from "void";
import { db, eq } from "void/db";

import { RBAC_MATRIX } from "@/lib/rbac";
import { updateFactorySchema } from "@/schemas/factory";
import { ServiceError } from "@/server/http/errors";
import { parseJson } from "@/server/http/request";
import { withUser } from "@/server/http/with-user";

const NOT_FOUND = 404;

/** FACTORY_SELECT_PROJECTION: api_key_hash is never selected. */
const projection = {
  id: factories.id,
  name: factories.name,
  receipt_images_per_row: factories.receiptImagesPerRow,
  created_at: factories.createdAt,
  updated_at: factories.updatedAt,
};

export const GET = defineHandler(
  withUser("read_factory", async (_c, user) => {
    const [data] = await db
      .select(projection)
      .from(factories)
      .where(eq(factories.id, user.factoryId));
    if (!data) throw new ServiceError("Factory not found.", NOT_FOUND);
    return { data };
  }),
);

export const PATCH = defineHandler(
  withUser(
    "factory_update",
    async (c, user) => {
      const input = await parseJson(c.req.raw, updateFactorySchema);
      const [data] = await db
        .update(factories)
        .set({
          name: input.name,
          receiptImagesPerRow: input.receipt_images_per_row,
          updatedAt: nowIso,
        })
        .where(eq(factories.id, user.factoryId))
        .returning(projection);
      if (!data) throw new ServiceError("Factory not found.", NOT_FOUND);
      return { data };
    },
    { roles: RBAC_MATRIX.factories.update },
  ),
);
