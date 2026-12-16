// GET /api/dashboard?from&to
// The signed-in user's factory: entry and weighment totals per capture mode over the range.
import { defineHandler } from "void";
import { db } from "void/db";

import { statsQuerySchema } from "@/schemas/dashboard";
import { getDashboardStats } from "@/server/dashboard/stats";
import { parseInput } from "@/server/http/request";
import { withUser } from "@/server/http/with-user";

export const GET = defineHandler(
  withUser("read_dashboard", async (c, user) => {
    const params = Object.fromEntries(new URL(c.req.url).searchParams);
    const { from, to } = parseInput(statsQuerySchema, params);
    return { data: await getDashboardStats(db, user.factoryId, from, to) };
  }),
);
