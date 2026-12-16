/**
 * The two test factories, each with a fresh API key returned for printing.
 */

import crypto from "node:crypto";
import { sha256Hex } from "../crypto.ts";
import type { Row } from "../sql.ts";

export function buildFactories(): {
  rows: (Row<"factories"> & { id: number })[];
  primaryFactoryId: number;
  secondaryFactoryId: number;
  rawApiKeys: Map<number, string>;
} {
  const rawApiKeys = new Map<number, string>();
  const rows: (Row<"factories"> & { id: number })[] = [
    { id: 1, name: "Meow Meow factory name", receiptImagesPerRow: 2 },
    { id: 2, name: "Apex Agro Logistics", receiptImagesPerRow: 2 },
  ].map((f) => {
    const rawKey = crypto.randomBytes(32).toString("hex");
    rawApiKeys.set(f.id, rawKey);
    return { ...f, apiKeyHash: sha256Hex(rawKey) };
  });

  return { rows, primaryFactoryId: 1, secondaryFactoryId: 2, rawApiKeys };
}
