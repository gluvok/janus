/**
 * Weighing centers with dedicated API keys, split between the two factories.
 */

import crypto from "node:crypto";
import { sha256Hex } from "../crypto.ts";
import type { Row } from "../sql.ts";

export function buildCenters({
  primaryFactoryId,
  secondaryFactoryId,
}: {
  primaryFactoryId: number;
  secondaryFactoryId: number;
}): {
  rows: Array<Row<"centers"> & { id: number; name: string }>;
  rawApiKeys: Map<number, string>;
  primaryCenterIds: number[];
  secondaryCenterIds: number[];
} {
  const configs = [
    { name: "North Weighbridge", factoryId: primaryFactoryId },
    { name: "South Inbound Scale", factoryId: primaryFactoryId },
    { name: "East Gate Outbound", factoryId: primaryFactoryId },
    { name: "Terminal 1 Bulk Scale", factoryId: primaryFactoryId },
    { name: "Terminal 2 Silo Platform", factoryId: primaryFactoryId },
    { name: "Apex Central Scale", factoryId: secondaryFactoryId },
    { name: "Apex Dockside Weighbridge", factoryId: secondaryFactoryId },
    { name: "Apex West Gate", factoryId: secondaryFactoryId },
  ];

  const rawApiKeys = new Map<number, string>();
  const rows = configs.map((c, i) => {
    const id = i + 1;
    const rawKey = crypto.randomBytes(32).toString("hex");
    rawApiKeys.set(id, rawKey);
    return { id, factoryId: c.factoryId, name: c.name, apiKeyHash: sha256Hex(rawKey) };
  });

  return {
    rows,
    rawApiKeys,
    primaryCenterIds: rows.filter((r) => r.factoryId === primaryFactoryId).map((r) => r.id),
    secondaryCenterIds: rows.filter((r) => r.factoryId === secondaryFactoryId).map((r) => r.id),
  };
}
