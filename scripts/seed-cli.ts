import * as z from "zod";
import { parseOrExit } from "./parse-or-exit.ts";
import { newPasswordSchema } from "../lib/schemas/users.ts";
import { boundedNameSchema } from "../lib/validation/helpers.ts";

export const cliOptionsSchema = z
  .strictObject({
    // The admin is named "Admin <factory>", which must fit the 50-character limit on user names.
    factory: boundedNameSchema("Factory name", 44).optional(),
    receipt_images_per_row: z.coerce
      .number()
      .int({ error: "Images per row must be an integer" })
      .min(1, { error: "Images per row must be at least 1" })
      .max(2, { error: "Images per row must be at most 2" })
      .default(2),
    centers: z.coerce
      .number()
      .int({ error: "Centers count must be an integer" })
      .min(1, { error: "Centers count must be at least 1" })
      .optional(),
    center_names: z
      .string()
      .transform((val) =>
        val
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      )
      .pipe(
        z.array(
          z
            .string()
            .min(3, { error: "Center names must be at least 3 characters" })
            .max(50, { error: "Center names must be at most 50 characters" }),
        ),
      )
      .default([]),
    admin_password: newPasswordSchema.optional(),
    help: z.boolean().default(false),
  })
  .refine((o) => o.centers === undefined || o.center_names.length <= o.centers, {
    error: "--center-names lists more names than --centers",
    path: ["center_names"],
  })
  .transform(({ centers, center_names, ...rest }) => ({
    ...rest,
    center_names: Array.from(
      { length: centers ?? Math.max(center_names.length, 1) },
      (_, i) => center_names[i] ?? `Center ${i + 1}`,
    ),
  }))
  // Checked on the final list: a generated "Center N" can collide with a given name.
  .refine((o) => new Set(o.center_names).size === o.center_names.length, {
    error: "Center names must be unique",
    path: ["center_names"],
  });

type CliOptions = z.output<typeof cliOptionsSchema>;

export function parseCliArgs(argv: string[]): CliOptions {
  const raw: Record<string, unknown> = {};

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") {
      raw.help = true;
    } else if (arg.startsWith("--")) {
      const key = arg.slice(2).replace(/-/g, "_");
      const next = argv[i + 1];
      if (next && !next.startsWith("--")) {
        raw[key] = next;
        i++;
      } else {
        throw new Error(
          `Missing value for "${arg}". Write it after the flag, e.g. --factory "Apex Agro".`,
        );
      }
    } else {
      throw new Error(
        `Unexpected word "${arg}". Put a value with spaces in quotes, e.g. --factory "Apex Agro".`,
      );
    }
  }

  return parseOrExit(cliOptionsSchema, raw, "Invalid CLI arguments");
}

export function printHelp() {
  console.log(`
Client Onboarding Seeder (scripts/seed.ts)

Provisions the minimal entities to onboard a new client, following schema.sql:
  • 1 New Factory (receipt_images_per_row: 1 to 2, auto-generated API key)
  • 1 New Admin user (username: the next free admin<N>)
  • N New Centers with dedicated API keys and unique factory constraints

Usage:
  pnpm run seed [options]

Options:
  --factory <name>                 Custom name for the factory (default: 'Factory <N>')
  --receipt-images-per-row <1-2>   Images per row on receipts between 1 and 2 (default: 2)
  --centers <count>                Number of centers to create (default: the number of names, or 1)
  --center-names <names>           Comma-separated center names (e.g. 'Terminal A,Terminal B');
                                   centers without a name are called 'Center <N>'
  --admin-password <pass>          Admin password (default: a random one, shown once)
  -h, --help                       Show this help guide

Examples:
  pnpm run seed
  pnpm run seed --factory "Apex Agro" --centers 2
  pnpm run seed --factory "Delta Grain" --center-names "Main Weighbridge,North Scale" --receipt-images-per-row 2
`);
}
