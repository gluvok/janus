import fs from "node:fs";
import * as z from "zod";

export function parseOrExit<T extends z.ZodType>(
  schema: T,
  input: unknown,
  label: string,
): z.output<T> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  console.error(`❌ ${label}:`);
  console.error(z.prettifyError(result.error));
  process.exit(1);
}

export function parseEnv<T extends z.ZodType>(schema: T): z.output<T> {
  // Use the first env file that exists; the variables may also come from the shell.
  const envFile = [".env.local", ".env"].find((file) => fs.existsSync(file));
  if (envFile) process.loadEnvFile(envFile);
  return parseOrExit(schema, process.env, "Environment configuration error");
}
