/**
 * Creates the test factories and issues each a fresh API key, printed for testing /api/v1.
 */

import crypto from "node:crypto";
import { supabase } from "../supabase.ts";
import type { FactoryConfig } from "./types.ts";
import { sha256Hex } from "../crypto.ts";

export async function seedFactories(): Promise<{
  primaryFactoryId: number;
  secondaryFactoryId: number;
}> {
  console.log("\n🏭 [1/6] Ensuring Core Factories...");

  const factoryConfigs: FactoryConfig[] = [
    { name: "Meow Meow factory name", receipt_images_per_row: 2 },
    { name: "Apex Agro Logistics", receipt_images_per_row: 2 },
  ];

  const targetFactoryNames = factoryConfigs.map((f) => f.name);
  const { data: existingFactories, error: existingFactoriesErr } = await supabase
    .from("factories")
    .select("id, name")
    .in("name", targetFactoryNames);

  if (existingFactoriesErr) throw existingFactoriesErr;

  const factoryMap = new Map<string, number>();
  for (const f of existingFactories ?? []) {
    factoryMap.set(f.name, f.id);
  }

  const missingFactories = factoryConfigs.filter((f) => !factoryMap.has(f.name));
  if (missingFactories.length > 0) {
    const factoriesToInsert = missingFactories.map((f) => ({
      name: f.name,
      receipt_images_per_row: f.receipt_images_per_row,
      api_key_hash: sha256Hex(crypto.randomBytes(32)),
    }));

    const { data: createdFactories, error: insertFactoriesErr } = await supabase
      .from("factories")
      .insert(factoriesToInsert)
      .select("id, name");

    if (insertFactoriesErr || !createdFactories) throw insertFactoriesErr;
    for (const f of createdFactories) {
      factoryMap.set(f.name, f.id);
    }
  }

  // Only the key's hash is stored, so a fresh key is issued on every run and printed for testing
  // /api/v1 (see docs/api-v1.md).
  const factoryApiKeys = new Map<string, string>();
  for (const [name, id] of factoryMap) {
    const rawKey = crypto.randomBytes(32).toString("hex");
    const { error: keyErr } = await supabase
      .from("factories")
      .update({ api_key_hash: sha256Hex(rawKey) })
      .eq("id", id);
    if (keyErr) throw keyErr;
    factoryApiKeys.set(name, rawKey);
  }

  const primaryFactoryId = factoryMap.get("Meow Meow factory name")!;
  const secondaryFactoryId = factoryMap.get("Apex Agro Logistics")!;
  console.log(`  ✓ Factories ready (Alpha: ${primaryFactoryId}, Apex: ${secondaryFactoryId})`);
  for (const [name, rawKey] of factoryApiKeys) {
    console.log(`  ✓ Factory '${name}' (ID: ${factoryMap.get(name)}) API Key: ${rawKey}`);
  }

  return { primaryFactoryId, secondaryFactoryId };
}
