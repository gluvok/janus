// GET/POST /api/quiet-harbor-gate/factories
// Lists factories or onboards a new one; raw keys and passwords are answered once.
import { env } from "cloudflare:workers";
import { defineHandler } from "void";

import { createFactorySchema } from "@/schemas/onboarding";
import { parseJson } from "@/server/http/request";
import { listFactories } from "@/server/onboarding/add-centers";
import { NO_STORE, withAdminPanel } from "@/server/onboarding/admin-password";
import { createFactory } from "@/server/onboarding/create-factory";

const CREATED = 201;
const OK = 200;

export const GET = defineHandler(
  withAdminPanel(async (c) => {
    const data = await listFactories(env.DB);
    return c.json({ data }, OK, NO_STORE);
  }),
);

export const POST = defineHandler(
  withAdminPanel(async (c) => {
    const input = await parseJson(c.req.raw, createFactorySchema);
    const data = await createFactory(env.DB, input);
    const message = `Factory "${input.name}" created with ${input.centers} center(s).`;
    return c.json({ data, message }, CREATED, NO_STORE);
  }),
);
