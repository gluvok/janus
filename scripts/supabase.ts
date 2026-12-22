import { createClient } from "@supabase/supabase-js";
import * as z from "zod";
import { parseEnv } from "./parse-or-exit.ts";

const env = parseEnv(
  z.object({
    SUPABASE_URL: z.url({ error: "SUPABASE_URL must be a valid URL" }),
    SUPABASE_SECRET_KEY: z.string().min(1, { error: "SUPABASE_SECRET_KEY is required" }),
  }),
);

export const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY);
export const SUPABASE_URL = env.SUPABASE_URL;
export const STORAGE_BUCKET = "mesto";
