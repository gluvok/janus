// POST /api/weighments/automatic/void: admins and managers void a record of their factory (void-service.ts).
import { env } from "cloudflare:workers";
import { defineHandler } from "void";

import { RBAC_MATRIX } from "@/lib/rbac";
import { voidRecordSchema } from "@/schemas/records";
import { parseJson } from "@/server/http/request";
import { withUser } from "@/server/http/with-user";
import { voidRecord } from "@/server/records/void";

export const POST = defineHandler(
  withUser(
    "void",
    async (c, user) => {
      const { id, reason } = await parseJson(c.req.raw, voidRecordSchema);
      return voidRecord(env.DB, {
        target: "weighments",
        mode: "automatic",
        id,
        reason,
        actorId: user.id,
        factoryId: user.factoryId,
      });
    },
    { roles: RBAC_MATRIX.weighments.void },
  ),
);
