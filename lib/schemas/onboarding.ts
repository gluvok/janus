import * as z from "zod";
import { boundedNameSchema } from "../validation/helpers.ts";
import { factoryEmailSchema } from "./factory.ts";

export const MAX_CENTERS_PER_FACTORY = 50;

export const adminPasswordSchema = z.strictObject({
  password: z
    .string()
    .min(1, { error: "Enter the admin password." })
    .max(128, { error: "Shorten the password to 128 characters or fewer." }),
});

const centerCountSchema = (minMessage: string, maxMessage: string) =>
  z
    .int({ error: "Enter a whole number of centers." })
    .min(1, { error: minMessage })
    .max(MAX_CENTERS_PER_FACTORY, { error: maxMessage });

/**
 * The name is capped at 37 characters so that "Center 50 of <name>" and "Admin <name>" both
 * fit the 50-character limit on center and user names.
 */
export const createFactorySchema = z.strictObject({
  name: boundedNameSchema("Factory name", 37).regex(/[a-z0-9]/i, {
    error: "Include at least one letter or number in the factory name.",
  }),
  email: z.union([factoryEmailSchema, z.literal("")]).optional(),
  centers: centerCountSchema(
    "A factory needs at least 1 center.",
    `A factory can start with at most ${MAX_CENTERS_PER_FACTORY} centers.`,
  ),
});
export type CreateFactoryInput = z.infer<typeof createFactorySchema>;

export const addCentersSchema = z.strictObject({
  factory_id: z.int32().positive({ error: "Select a factory." }),
  centers: centerCountSchema(
    "Add at least 1 center.",
    `Add at most ${MAX_CENTERS_PER_FACTORY} centers at a time.`,
  ),
});
export type AddCentersInput = z.infer<typeof addCentersSchema>;

export interface CreatedFactory {
  factory: { id: number; name: string };
  /** The factory's own key for /api/v1, shown once. */
  api_key: string;
  admin: { username: string; password: string };
  centers: { name: string; api_key: string }[];
}

/** A factory as the onboarding panel lists it, to pick one to add centers to. */
export interface AdminFactory {
  id: number;
  name: string;
  center_count: number;
}

export interface AddedCenters {
  factory: { id: number; name: string };
  centers: { name: string; api_key: string }[];
}

/** "Acme Sugar" → acme_sugar. */
export function factorySlug(factoryName: string): string {
  return factoryName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/** "Acme Sugar" → acme_sugar_admin. The password is random and made by the server. */
export function adminUsername(factoryName: string): string {
  return `${factorySlug(factoryName)}_admin`;
}

/** The database limit on center names (chk_centers_name). */
const MAX_CENTER_NAME_LENGTH = 50;
const CENTER_PREFIX = "Center ";
/** Larger numbers come from hand-renamed centers, not from this panel. */
const CENTER_NUMBER = /^\d{1,6}$/;

/**
 * "Center 3 of Acme". A factory renamed past 37 characters would make that too long for the
 * database, so its centers are "Center 3": names only need to be unique within the factory.
 */
function centerName(factoryName: string, n: number): string {
  const full = `${CENTER_PREFIX}${n} of ${factoryName}`;
  return full.length <= MAX_CENTER_NAME_LENGTH ? full : `${CENTER_PREFIX}${n}`;
}

export function centerNames(factoryName: string, count: number, start = 1): string[] {
  return Array.from({ length: count }, (_, i) => centerName(factoryName, start + i));
}

/**
 * The number after the highest "Center N of <factory>" or "Center N" among a factory's
 * centers, so new names continue the sequence and can't clash with existing ones.
 * The factory name is compared as plain text: it may contain characters such as "(" or "+".
 */
export function nextCenterNumber(factoryName: string, existingNames: string[]): number {
  const suffix = ` of ${factoryName}`;
  let highest = 0;
  for (const name of existingNames) {
    if (!name.startsWith(CENTER_PREFIX)) continue;
    const rest = name.slice(CENTER_PREFIX.length);
    const number = rest.endsWith(suffix) ? rest.slice(0, -suffix.length) : rest;
    if (CENTER_NUMBER.test(number)) highest = Math.max(highest, Number(number));
  }
  return highest + 1;
}
