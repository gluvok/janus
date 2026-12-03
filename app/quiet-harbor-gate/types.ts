import * as z from "zod";

export const MAX_CENTERS_PER_FACTORY = 50;

/**
 * The name is capped at 37 characters so that "Center 50 of <name>" and "Admin <name>" both
 * fit the 50-character limit on center and user names.
 */
export const adminPasswordSchema = z.strictObject({
  password: z.string().min(1, { error: "Enter the admin password." }),
});

export const createFactorySchema = z.strictObject({
  name: z
    .string()
    .trim()
    .min(3, { error: "Factory name must be at least 3 characters" })
    .max(37, { error: "Factory name must not exceed 37 characters" })
    .regex(/[a-z0-9]/i, { error: "Factory name must contain a letter or a number" }),
  centers: z
    .int({ error: "Number of centers must be a whole number" })
    .min(1, { error: "A factory needs at least 1 center" })
    .max(MAX_CENTERS_PER_FACTORY, {
      error: `A factory can start with at most ${MAX_CENTERS_PER_FACTORY} centers`,
    }),
});
export type CreateFactoryInput = z.infer<typeof createFactorySchema>;

export interface CreatedFactory {
  factory: { id: number; name: string };
  admin: { username: string; password: string };
  centers: { name: string; api_key: string }[];
}

/** "Acme Sugar" → acme_sugar_admin / acme_sugar_admin_123. */
export function adminCredentials(factoryName: string): { username: string; password: string } {
  const slug = factoryName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return { username: `${slug}_admin`, password: `${slug}_admin_123` };
}

export function centerNames(factoryName: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => `Center ${i + 1} of ${factoryName}`);
}
