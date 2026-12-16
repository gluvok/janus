// POST /api/quiet-harbor-gate/verify
// The onboarding panel's password screen: answers 200 only when the password is right.
import { defineHandler } from "void";

import { NO_STORE, withAdminPanel } from "@/server/onboarding/admin-password";

export const POST = defineHandler(
  withAdminPanel((c) => c.json({ data: { ok: true as const } }, 200, NO_STORE)),
);
