/**
 * Client onboarding seed script for Mesto, following the rules in schema.sql.
 * Provisions core infrastructure required to onboard a new client:
 * 1. A new Factory (with receipt_images_per_row constraint validation: 1-2, auto-generated API key)
 * 2. A new Admin user (dynamically numbered based on existing admins)
 * 3. Centers for the new factory with dedicated API keys
 */

import crypto from "node:crypto";
import argon2 from "argon2";
import { SUPABASE_URL, supabase } from "./supabase.ts";
import { newApiKey, sha256Hex } from "../lib/auth/hash.ts";
import { parseCliArgs, printHelp } from "./seed-cli.ts";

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

  console.log("\n🔍 Inspecting existing database state...");

  const [factoriesRes, adminsRes] = await Promise.all([
    supabase.from("factories").select("id, name"),
    supabase.from("users").select("id, username").eq("role", "admin"),
  ]);

  if (factoriesRes.error) throw factoriesRes.error;
  if (adminsRes.error) throw adminsRes.error;

  const existingFactories = factoriesRes.data;
  const existingAdmins = adminsRes.data;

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
  // Usernames are easy to guess, so a fixed default password would let anyone sign in.
  const adminPassword = args.admin_password ?? crypto.randomBytes(12).toString("base64url");

  console.log(
    `  • Existing Factories: ${existingFactories.length} → Next Factory: '${factoryName}'`,
  );
  console.log(
    `  • Existing Admins:    ${existingAdmins.length} → Next Admin:   '${adminUsername}'`,
  );

  const centers = args.center_names.map((name) => ({ name, api_key: newApiKey() }));
  const factoryApiKey = newApiKey();

  console.log(
    `\n🏭 Creating factory '${factoryName}' with admin '${adminUsername}' and ${centers.length} center(s)...`,
  );
  // One database function inserts the factory, the admin and the centers in a single
  // transaction, so a failure leaves nothing half-made (records can't be deleted afterwards).
  const { data: factory, error: factoryError } = await supabase.rpc("create_factory", {
    p_name: factoryName,
    p_api_key_hash: sha256Hex(factoryApiKey),
    p_admin_username: adminUsername,
    p_admin_name: adminName,
    p_admin_password_hash: await argon2.hash(adminPassword),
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
  console.log(`  • Factory API Key (/api/v1): ${factoryApiKey}`);
  console.log(`  • Admin:     ${adminUsername} / ${adminPassword}`);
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
