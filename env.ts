import { defineEnv } from "void/env";
import { z } from "zod";

export default defineEnv({
  ADMIN_PANEL_PASSWORD: z.string().min(1),
});
