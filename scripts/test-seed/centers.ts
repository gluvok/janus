/**
 * Provisions weighing centers with dedicated API keys partitioned by factory.
 */

import { ensureRows, requireId } from "./ensure-rows.ts";
import { newApiKey, sha256Hex } from "../../lib/auth/hash.ts";

const PRIMARY_CENTERS = [
  "North Weighbridge",
  "South Inbound Scale",
  "East Gate Outbound",
  "Terminal 1 Bulk Scale",
  "Terminal 2 Silo Platform",
];
const SECONDARY_CENTERS = ["Apex Central Scale", "Apex Dockside Weighbridge", "Apex West Gate"];

const centerKey = (c: { factory_id: number; name: string }) => `${c.factory_id}:${c.name}`;

export async function seedCenters({
  primaryFactoryId,
  secondaryFactoryId,
}: {
  primaryFactoryId: number;
  secondaryFactoryId: number;
}): Promise<{ primaryCenterIds: number[]; secondaryCenterIds: number[] }> {
  console.log("\n⚖️ [3/6] Seeding Centers for each factory...");

  // Only the key's hash is stored, so a raw key can be printed only for a center created now.
  const rawKeys = new Map<string, string>();
  const centerConfigs = [
    ...PRIMARY_CENTERS.map((name) => ({ name, factory_id: primaryFactoryId })),
    ...SECONDARY_CENTERS.map((name) => ({ name, factory_id: secondaryFactoryId })),
  ].map((c) => {
    const rawKey = newApiKey();
    rawKeys.set(centerKey(c), rawKey);
    return { ...c, api_key_hash: sha256Hex(rawKey) };
  });

  const { ids, created } = await ensureRows("centers", centerConfigs, {
    column: "name",
    keyOf: centerKey,
  });
  for (const c of created) {
    console.log(`  ✓ Center '${c.name}' (ID: ${c.id}) API Key: ${rawKeys.get(centerKey(c))}`);
  }

  const idsFor = (factoryId: number, names: string[]) =>
    names.map((name) => requireId(ids, centerKey({ factory_id: factoryId, name })));
  const primaryCenterIds = idsFor(primaryFactoryId, PRIMARY_CENTERS);
  const secondaryCenterIds = idsFor(secondaryFactoryId, SECONDARY_CENTERS);

  console.log(
    `  ✓ Centers ready: ${primaryCenterIds.length} for primary factory, ${secondaryCenterIds.length} for Apex.`,
  );

  return { primaryCenterIds, secondaryCenterIds };
}
