/**
 * Creates the test factories and issues each a fresh API key, printed for testing /api/v1.
 */

import { supabase } from "../supabase.ts";
import { ensureRows, requireId } from "./ensure-rows.ts";
import { newApiKey, sha256Hex } from "../../lib/auth/hash.ts";

const PRIMARY_FACTORY = "Meow Meow factory name";
const SECONDARY_FACTORY = "Apex Agro Logistics";

export async function seedFactories(): Promise<{
  primaryFactoryId: number;
  secondaryFactoryId: number;
}> {
  console.log("\n🏭 [1/6] Ensuring Core Factories...");

  // Only the key's hash is stored, so a fresh key is issued on every run and printed for testing
  // /api/v1 (see docs/api-v1.md).
  const rawKeys = new Map([PRIMARY_FACTORY, SECONDARY_FACTORY].map((name) => [name, newApiKey()]));
  const factoryConfigs = [...rawKeys].map(([name, rawKey]) => ({
    name,
    receipt_images_per_row: 2,
    api_key_hash: sha256Hex(rawKey),
  }));

  const { ids, created } = await ensureRows("factories", factoryConfigs, {
    column: "name",
    keyOf: (f) => f.name,
  });

  const createdNames = new Set(created.map((f) => f.name));
  await Promise.all(
    factoryConfigs
      .filter((f) => !createdNames.has(f.name))
      .map(async (f) => {
        const { error } = await supabase
          .from("factories")
          .update({ api_key_hash: f.api_key_hash })
          .eq("id", requireId(ids, f.name));
        if (error) throw error;
      }),
  );

  const primaryFactoryId = requireId(ids, PRIMARY_FACTORY);
  const secondaryFactoryId = requireId(ids, SECONDARY_FACTORY);
  console.log(
    `  ✓ Factories ready (${PRIMARY_FACTORY}: ${primaryFactoryId}, Apex: ${secondaryFactoryId})`,
  );
  for (const [name, rawKey] of rawKeys) {
    console.log(`  ✓ Factory '${name}' (ID: ${ids.get(name)}) API Key: ${rawKey}`);
  }

  return { primaryFactoryId, secondaryFactoryId };
}
