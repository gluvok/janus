// POST /api/quiet-harbor-gate/factories
// Onboards a factory with its admin and centers; the raw keys and password are answered once.
import { env } from "cloudflare:workers";
import { defineHandler } from "void";

import { createFactorySchema } from "@/schemas/onboarding";
import { parseJson } from "@/server/http/request";
import { NO_STORE, withAdminPanel } from "@/server/onboarding/admin-password";
import { createFactory } from "@/server/onboarding/create-factory";

const CREATED = 201;

export const POST = defineHandler(
  withAdminPanel(async (c) => {
    const input = await parseJson(c.req.raw, createFactorySchema);
    const data = await createFactory(env.DB, input);
    const message = `Factory "${input.name}" created with ${input.centers} center(s).`;
    return c.json({ data, message }, CREATED, NO_STORE);
  }),
);
