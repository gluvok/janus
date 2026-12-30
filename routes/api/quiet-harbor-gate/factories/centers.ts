// POST /api/quiet-harbor-gate/factories/centers
// Adds centers to an existing factory; raw API keys are answered once.
import { env } from "cloudflare:workers";
import { defineHandler } from "void";

import { addCentersSchema } from "@/schemas/onboarding";
import { parseJson } from "@/server/http/request";
import { addCenters } from "@/server/onboarding/add-centers";
import { NO_STORE, withAdminPanel } from "@/server/onboarding/admin-password";

const CREATED = 201;

export const POST = defineHandler(
  withAdminPanel(async (c) => {
    const input = await parseJson(c.req.raw, addCentersSchema);
    const data = await addCenters(env.DB, input);
    const message = `Added ${input.centers} center(s) to "${data.factory.name}".`;
    return c.json({ data, message }, CREATED, NO_STORE);
  }),
);
