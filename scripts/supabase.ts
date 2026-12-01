/**
 * @file scripts/supabase.ts
 * @description Dedicated Supabase client for CLI scripts and database seeding.
 * Loads local environment variables before client instantiation.
 */

import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

// Use the first env file that exists; the variables may also come from the shell.
const envFile = [".env.local", ".env"].find((file) => fs.existsSync(file));
if (envFile) process.loadEnvFile(envFile);

const envSchema = z.object({
  SUPABASE_URL: z.url({ error: "SUPABASE_URL must be a valid URL" }),
  SUPABASE_KEY: z.string().min(1, {
    error: "SUPABASE_SECRET_KEY, SUPABASE_SERVICE_ROLE_KEY or SUPABASE_PUBLISHABLE_KEY is required",
  }),
});

const parsedEnv = envSchema.safeParse({
  SUPABASE_URL: process.env.SUPABASE_URL,
  SUPABASE_KEY:
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY,
});

if (!parsedEnv.success) {
  console.error("❌ Environment configuration error:");
  for (const issue of parsedEnv.error.issues) {
    console.error(`   • ${issue.path.join(".")}: ${issue.message}`);
  }
  process.exit(1);
}

export const supabase = createClient(parsedEnv.data.SUPABASE_URL, parsedEnv.data.SUPABASE_KEY);
export const SUPABASE_URL = parsedEnv.data.SUPABASE_URL;
