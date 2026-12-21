/**
 * Client onboarding seed script for GluVok, following the rules in schema.sql.
 * Provisions core infrastructure required to onboard a new client:
 * 1. A new Factory (with receipt_images_per_row constraint validation: 1-2, auto-generated API key)
 * 2. A new Admin user (dynamically numbered based on existing admins)
 * 3. Centers for the new factory with dedicated API keys
 */

import argon2 from "argon2";
import * as z from "zod";
import { SUPABASE_URL, supabase } from "./supabase.ts";
import { newApiKey, sha256Hex } from "../lib/auth/hash.ts";
import { passwordSchema } from "../lib/schemas/users.ts";

const cliOptionsSchema = z.strictObject({
  factory: z.string().trim().min(1).optional(),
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
    .default(1),
  center_names: z
    .string()
    .transform((val) =>
      val
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    )
    .pipe(
      z
        .array(
          z
            .string()
            .min(3, { error: "Center names must be at least 3 characters" })
            .max(50, { error: "Center names must be at most 50 characters" }),
        )
        .refine((names) => new Set(names).size === names.length, {
          error: "Center names must be unique",
        }),
    )
    .optional(),
  // The login form's own rule (trimmed, 6 to 128 characters), so the seeded admin can sign in.
  admin_password: passwordSchema.default("admin123"),
  help: z.boolean().default(false),
});

type CliOptions = z.infer<typeof cliOptionsSchema>;

function parseCliArgs(argv: string[]): CliOptions {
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
        raw[key] = true;
      }
    }
  }

  const result = cliOptionsSchema.safeParse(raw);
  if (!result.success) {
    console.error("❌ Invalid CLI arguments:");
    console.error(z.prettifyError(result.error));
    process.exit(1);
  }

  return result.data;
}

function printHelp() {
  console.log(`
Client Onboarding Seeder (scripts/seed.ts)

Provisions the minimal entities to onboard a new client, following schema.sql:
  • 1 New Factory (receipt_images_per_row: 1 to 2, auto-generated API key)
  • 1 New Admin user (username auto-indexed from current admin count)
  • N New Centers with dedicated API keys and unique factory constraints

Usage:
  pnpm run seed [options]

Options:
  --factory <name>                 Custom name for the factory (default: 'Factory <N>')
  --receipt-images-per-row <1-2>   Images per row on receipts between 1 and 2 (default: 2)
  --centers <count>                Number of centers to create (default: 1)
  --center-names <names>           Comma-separated center names (e.g. 'Terminal A,Terminal B')
  --admin-password <pass>          Admin password (default: 'admin123')
  -h, --help                       Show this help guide

Examples:
  pnpm run seed
  pnpm run seed --factory "Apex Agro" --centers 2
  pnpm run seed --factory "Delta Grain" --center-names "Main Weighbridge,North Scale" --receipt-images-per-row 2
`);
}

function getNextSuffix(existingValues: string[], pattern: RegExp, fallbackCount: number): number {
  let max = 0;
  for (const val of existingValues) {
    const match = val.match(pattern);
    if (match) {
      const num = parseInt(match[1], 10);
      if (num > max) max = num;
    }
  }
  return Math.max(max + 1, fallbackCount + 1);
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));

  if (args.help) {
    printHelp();
    return;
  }

  console.log("=================================================");
  console.log("🚀 Mesto Client Onboarding Seeder");
  console.log(`📡 Supabase Endpoint: ${SUPABASE_URL}`);
  console.log("=================================================");

  // Existing counts and name suffixes, in one batch
  console.log("\n🔍 Inspecting existing database state...");

  const [factoriesRes, adminsRes] = await Promise.all([
    supabase.from("factories").select("id, name"),
    supabase.from("users").select("id, username").eq("role", "admin"),
  ]);

  if (factoriesRes.error) throw factoriesRes.error;
  if (adminsRes.error) throw adminsRes.error;

  const existingFactories = factoriesRes.data ?? [];
  const existingAdmins = adminsRes.data ?? [];

  const nextFactoryNum = getNextSuffix(
    existingFactories.map((f) => f.name),
    /^Factory\s+(\d+)$/i,
    existingFactories.length,
  );

  const nextAdminNum = getNextSuffix(
    existingAdmins.map((u) => u.username),
    /^admin(\d+)$/i,
    existingAdmins.length,
  );

  const factoryName = args.factory ?? `Factory ${nextFactoryNum}`;
  const adminUsername = `admin${nextAdminNum}`;
  const adminName = `Admin ${factoryName}`;

  console.log(
    `  • Existing Factories: ${existingFactories.length} → Next Factory: '${factoryName}'`,
  );
  console.log(
    `  • Existing Admins:    ${existingAdmins.length} → Next Admin:   '${adminUsername}'`,
  );

  const centers = Array.from({ length: args.centers }, (_, i) => ({
    name: args.center_names?.[i] ?? `Center ${i + 1}`,
    api_key: newApiKey(),
  }));

  console.log(
    `\n🏭 Creating factory '${factoryName}' with admin '${adminUsername}' and ${args.centers} center(s)...`,
  );
  // One database function inserts the factory, the admin and the centers in a single
  // transaction, so a failure leaves nothing half-made (records can't be deleted afterwards).
  const { data: factory, error: factoryError } = await supabase.rpc("create_factory", {
    p_name: factoryName,
    p_api_key_hash: sha256Hex(newApiKey()),
    p_admin_username: adminUsername,
    p_admin_name: adminName,
    p_admin_password_hash: await argon2.hash(args.admin_password),
    p_centers: centers.map((center) => ({
      name: center.name,
      api_key_hash: sha256Hex(center.api_key),
    })),
  });
  if (factoryError) throw factoryError;

  // create_factory leaves receipt_images_per_row at the column default (2); the factory is
  // already complete, so a failure here leaves nothing half-made.
  if (args.receipt_images_per_row !== 2) {
    const { error } = await supabase
      .from("factories")
      .update({ receipt_images_per_row: args.receipt_images_per_row })
      .eq("id", factory.id);
    if (error) throw error;
  }

  // Summary. Only the SHA-256 hash of each center key is stored; the raw key is shown once here
  // for device provisioning.
  console.log("\n=================================================");
  console.log("🎉 Client Onboarding Completed Successfully!");
  console.log("=================================================");
  console.log("📋 Summary of Provisioned Resources:");
  console.log(
    `  • Factory:   ${factory.name} (ID: ${factory.id}, receipt images per row: ${args.receipt_images_per_row})`,
  );
  console.log(`  • Admin:     ${adminUsername} / ${args.admin_password}`);
  console.log("  • Centers & Scale API Keys:");
  for (const center of centers) {
    console.log(`    - ${center.name} ➜ API Key: ${center.api_key}`);
  }
  console.log("=================================================");
}

main().catch((err) => {
  console.error("❌ Onboarding seeding failed:", err);
  process.exit(1);
});
