/**
 * Dedicated Supabase client for CLI scripts and database seeding.
 * Loads local environment variables before client instantiation.
 */

import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";
import * as z from "zod";

// Use the first env file that exists; the variables may also come from the shell.
const envFile = [".env.local", ".env"].find((file) => fs.existsSync(file));
if (envFile) process.loadEnvFile(envFile);

const envSchema = z.object({
  SUPABASE_URL: z.url({ error: "SUPABASE_URL must be a valid URL" }),
  SUPABASE_SECRET_KEY: z.string().min(1, { error: "SUPABASE_SECRET_KEY is required" }),
});

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error("❌ Environment configuration error:");
  console.error(z.prettifyError(parsedEnv.error));
  process.exit(1);
}

export const supabase = createClient(
  parsedEnv.data.SUPABASE_URL,
  parsedEnv.data.SUPABASE_SECRET_KEY,
);
export const SUPABASE_URL = parsedEnv.data.SUPABASE_URL;
