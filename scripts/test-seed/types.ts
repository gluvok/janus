/**
 * Shared shapes for the test seed pipeline.
 */

import type { Row } from "../sql.ts";

export interface SeedContext {
  primaryFactoryId: number;
  secondaryFactoryId: number;
  /** Username → Better Auth user id. */
  userIds: Map<string, string>;
  primaryCenterIds: number[];
  secondaryCenterIds: number[];
}

/** Entry rows with the fields the builders read set to plain values. */
interface BuiltEntry {
  id: number;
  centerId: number;
  vehicleNumber: string;
  weight: number;
  type: "in" | "out" | "void";
  images: string[];
  createdAt: string;
}
export type AutomaticEntryRow = Row<"automatic_entries"> & BuiltEntry;
export type ManualEntryRow = Row<"manual_entries"> & BuiltEntry;
export type ManualWeighmentRow = Row<"manual_weighments"> & {
  id: number;
  inEntryId: number;
  outEntryId: number;
  type: "inbound" | "outbound" | "void";
};
export type WeighmentRow = Omit<Row<"automatic_weighments">, "type"> & {
  id: number;
  inEntryId: number;
  outEntryId: number;
  type: "inbound" | "outbound" | "void" | "split";
};
