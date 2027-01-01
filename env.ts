import { createEnv } from "@t3-oss/env-nextjs";
import * as z from "zod";

/**
 * Every server variable the app needs, checked once when this module loads. All of them are
 * required, also by `next build`, which loads the routes that read them; a build without the real
 * values needs placeholders of the right form, as in .github/workflows/ci.yml.
 */
export const env = createEnv({
  server: {
    SUPABASE_URL: z.url({ protocol: /^https?$/ }),
    SUPABASE_SECRET_KEY: z.string().min(1),
    UPSTASH_REDIS_REST_URL: z.url({ protocol: /^https?$/ }),
    UPSTASH_REDIS_REST_TOKEN: z.string().min(1),
    ADMIN_PANEL_PASSWORD: z.string().min(1),
    R2_ACCOUNT_ID: z.string().min(1),
    R2_ACCESS_KEY_ID: z.string().min(1),
    R2_SECRET_ACCESS_KEY: z.string().min(1),
    R2_BUCKET: z.string().min(1),
    R2_PUBLIC_URL: z.url({ protocol: /^https?$/ }),
    RESEND_API_KEY: z.string().min(1),
    RESEND_FROM_EMAIL: z.email(),
  },
  shared: {
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  },
  client: {},
  experimental__runtimeEnv: { NODE_ENV: process.env.NODE_ENV },
  // A blank value (e.g. `ADMIN_PANEL_PASSWORD=`) counts as missing, not as "".
  emptyStringAsUndefined: true,
  skipValidation: process.env.NODE_ENV === "test",
});
