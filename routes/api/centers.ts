// GET /api/centers: the signed-in factory's centers, searched, sorted and paged.
// PATCH /api/centers: an admin renames one of the factory's centers.
// Texts and status codes are the migration's (MIG/app/api/centers/route.ts:30-62).
import { centers } from "@schema";
import { nowIso } from "../../db/schema/columns.ts";
import { defineHandler } from "void";
import { and, db, eq } from "void/db";

import { RBAC_MATRIX } from "@/lib/rbac";
import { updateCenterSchema } from "@/schemas/centers";
import { ServiceError } from "@/server/http/errors";
import { parseJson } from "@/server/http/request";
import { withUser } from "@/server/http/with-user";
import { runList } from "@/server/list/engine";
import { wantsAll } from "@/server/list/parse";
import { centersSource } from "@/server/list/sources/centers";

const NOT_FOUND = 404;
const CONFLICT = 409;

/** D1 reports a duplicate (factory_id, name) as "UNIQUE constraint failed", maybe under a wrapper. */
function isUniqueViolation(err: unknown): boolean {
  for (let cause = err, depth = 0; cause instanceof Error && depth < 5; depth++) {
    if (cause.message.includes("UNIQUE constraint failed")) return true;
    cause = cause.cause;
  }
  return false;
}

export const GET = defineHandler(
  withUser("read_centers", async (c, user) => {
    const searchParams = new URL(c.req.url).searchParams;
    const all = wantsAll(searchParams);
    const result = await runList(db, centersSource, searchParams, user.factoryId, { all });
    return all ? { data: result.data } : result;
  }),
);

export const PATCH = defineHandler(
  withUser(
    "center_update",
    async (c, user) => {
      const { id, name } = await parseJson(c.req.raw, updateCenterSchema);
      const rows = await db
        .update(centers)
        .set({ name, updatedAt: nowIso })
        .where(and(eq(centers.id, id), eq(centers.factoryId, user.factoryId)))
        .returning({
          id: centers.id,
          name: centers.name,
          created_at: centers.createdAt,
          updated_at: centers.updatedAt,
        })
        .catch((err: unknown) => {
          if (!isUniqueViolation(err)) throw err;
          throw new ServiceError(
            `Center with name "${name}" already exists in this factory.`,
            CONFLICT,
          );
        });
      const [data] = rows;
      if (!data) throw new ServiceError("Center not found or has been deleted.", NOT_FOUND);
      return { data, message: `Center "${name}" updated successfully.` };
    },
    { roles: RBAC_MATRIX.centers.update },
  ),
);
