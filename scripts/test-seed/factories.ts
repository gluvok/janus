/**
 * The two test factories, each with a generated API key.
 */

import crypto from "node:crypto";
import { sha256Hex } from "../crypto.ts";
import type { Row } from "../sql.ts";

export function buildFactories(): {
  rows: Row<"factories">[];
  primaryFactoryId: number;
  secondaryFactoryId: number;
} {
  const rows: Row<"factories">[] = [
    { id: 1, name: "Meow Meow factory name", receiptImagesPerRow: 2 },
    { id: 2, name: "Apex Agro Logistics", receiptImagesPerRow: 2 },
  ].map((f) => ({ ...f, apiKeyHash: sha256Hex(crypto.randomBytes(32)) }));

  return { rows, primaryFactoryId: 1, secondaryFactoryId: 2 };
}
