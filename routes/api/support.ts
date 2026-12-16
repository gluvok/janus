// POST /api/support
// A staff member's free-text message to the Janus team, stored for later review.
import { supportRequests } from "@schema";
import { defineHandler } from "void";
import { db } from "void/db";

import { createSupportRequestSchema } from "@/schemas/support";
import { parseJson } from "@/server/http/request";
import { withUser } from "@/server/http/with-user";

const CREATED = 201;

export const POST = defineHandler(
  withUser("support", async (c, user) => {
    const input = await parseJson(c.req.raw, createSupportRequestSchema);
    const [created] = await db
      .insert(supportRequests)
      .values({ createdBy: user.id, message: input.message })
      .returning({ id: supportRequests.id });
    return c.json({ data: created, message: "Support request submitted." }, CREATED);
  }),
);
