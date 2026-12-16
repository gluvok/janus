/**
 * Client onboarding seed. Adds to whatever is in the database:
 * 1. A new factory (receipt images per row 1 to 2, generated API key)
 * 2. A new admin user, numbered after the existing admins, who signs in by username
 * 3. N centers, each with its own API key
 *
 * Local D1 by default; pass --remote to write to the deployed database.
 */

import crypto from "node:crypto";
import * as z from "zod";
import { sha256Hex } from "./crypto.ts";
import { Raw, type Target, insertSql, queryJson, runSql } from "./sql.ts";
import { checkPassword, sqlRows, staffRows } from "./users.ts";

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
    // Checked here because the centers are inserted after the factory and admin.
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
  // The login form's own rule (6 to 128 characters, not trimmed), so the seeded admin can sign in.
  admin_password: z
    .string()
    .refine(
      (pw) => {
        try {
          checkPassword(pw);
          return true;
        } catch {
          return false;
        }
      },
      { error: "Password must be 6 to 128 characters" },
    )
    .optional(),
  remote: z.boolean().default(false),
  help: z.boolean().default(false),
});

type CliOptions = z.infer<typeof cliOptionsSchema>;

// Only for the local database: it is public, so a deployed admin must never get it.
const LOCAL_ADMIN_PASSWORD = "admin123";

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
    return process.exit(1);
  }

  return result.data;
}

function printHelp() {
  console.log(`
Client Onboarding Seeder (scripts/seed.ts)

Provisions the minimal entities to onboard a new client:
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
  --admin-password <pass>          Admin password (default 'admin123' on the local database;
                                   required with --remote)
  --remote                         Write to the deployed D1 database instead of the local one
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

  if (args.remote && args.admin_password === undefined) {
    console.error("❌ --remote needs an explicit --admin-password: the default one is public.");
    return process.exit(1);
  }
  const adminPassword = args.admin_password ?? LOCAL_ADMIN_PASSWORD;

  const target: Target = { remote: args.remote };

  console.log("=================================================");
  console.log("🚀 Janus Client Onboarding Seeder");
  console.log(`🗄️  Database: ${target.remote ? "deployed D1 (--remote)" : "local D1"}`);
  console.log("=================================================");

  console.log("\n🔍 Inspecting existing database state...");
  const [existingFactories, existingAdmins] = queryJson<{ name: string }>(
    `SELECT name FROM factories; SELECT displayUsername AS name FROM "user" WHERE role = 'admin';`,
    target,
  );

  const nextFactoryNum = getNextSuffix(
    existingFactories.map((f) => f.name),
    /^Factory\s+(\d+)$/i,
    existingFactories.length,
  );
  const nextAdminNum = getNextSuffix(
    existingAdmins.map((u) => u.name),
    /^admin(\d+)$/i,
    existingAdmins.length,
  );

  const factoryName = args.factory ?? `Factory ${nextFactoryNum}`;
  const adminUsername = `admin${nextAdminNum}`;

  console.log(
    `  • Existing Factories: ${existingFactories.length} → Next Factory: '${factoryName}'`,
  );
  console.log(
    `  • Existing Admins:    ${existingAdmins.length} → Next Admin:   '${adminUsername}'`,
  );

  // Only the SHA-256 hash is stored; the raw factory key is printed once below for /api/v1 reads.
  const rawFactoryKey = crypto.randomBytes(32).toString("hex");
  const factoryKeyHash = sha256Hex(rawFactoryKey);
  const factoryId = new Raw(`(SELECT id FROM factories WHERE api_key_hash = '${factoryKeyHash}')`);

  const staff = sqlRows(
    await staffRows([
      {
        username: adminUsername,
        name: `Admin ${factoryName}`,
        role: "admin",
        factoryId,
        password: adminPassword,
      },
    ]),
  );

  const centers = Array.from({ length: args.centers }, (_, i) => {
    const rawApiKey = crypto.randomBytes(32).toString("hex");
    return {
      name: args.center_names?.[i] ?? `Center ${i + 1}`,
      rawApiKey,
      apiKeyHash: sha256Hex(rawApiKey),
    };
  });

  console.log(
    `\n🏭 Writing factory '${factoryName}', admin '${adminUsername}' and ${centers.length} center(s)...`,
  );
  runSql(
    [
      ...insertSql("factories", [
        {
          name: factoryName,
          receiptImagesPerRow: args.receipt_images_per_row,
          apiKeyHash: factoryKeyHash,
        },
      ]),
      ...insertSql("user", staff.user),
      ...insertSql("account", staff.account),
      ...insertSql(
        "centers",
        centers.map((c) => ({ factoryId, name: c.name, apiKeyHash: c.apiKeyHash })),
      ),
    ],
    target,
  );

  const [[factory], createdCenters] = queryJson<{ id: number; name: string; api_key_hash: string }>(
    `SELECT id, name, api_key_hash FROM factories WHERE api_key_hash = '${factoryKeyHash}';
     SELECT c.id, c.name, c.api_key_hash FROM centers c JOIN factories f ON f.id = c.factory_id
       WHERE f.api_key_hash = '${factoryKeyHash}' ORDER BY c.id;`,
    target,
  );

  // Only the SHA-256 hash is stored; the raw key is shown once here for device provisioning.
  const rawKeyByHash = new Map(centers.map((c) => [c.apiKeyHash, c.rawApiKey]));

  console.log("\n=================================================");
  console.log("🎉 Client Onboarding Completed Successfully!");
  console.log("=================================================");
  console.log("📋 Summary of Provisioned Resources:");
  console.log(`  • Factory:   ${factory.name} (ID: ${factory.id}) ➜ API Key: ${rawFactoryKey}`);
  console.log(`  • Admin:     ${adminUsername} / ${adminPassword}`);
  console.log("  • Centers & Scale API Keys:");
  for (const center of createdCenters) {
    console.log(
      `    - ${center.name} (ID: ${center.id}) ➜ API Key: ${rawKeyByHash.get(center.api_key_hash)}`,
    );
  }
  console.log("=================================================");
}

main().catch((err) => {
  console.error("❌ Onboarding seeding failed:", err);
  process.exit(1);
});
