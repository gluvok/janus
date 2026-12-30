// The centers list, replacing the migration's centers table read (MIG/app/api/centers/route.ts:
// 17-28). The projection is exactly id, name, created_at, updated_at: api_key_hash and factory_id
// are never selected. A center belongs to a factory directly (centers.factory_id).
import { centers } from "@schema";
import { count, eq } from "void/db";

import type { Center } from "@/schemas/centers";

import type { ListSource } from "../engine.ts";

const projection = {
  id: centers.id,
  name: centers.name,
  created_at: centers.createdAt,
  updated_at: centers.updatedAt,
};

export const centersSource: ListSource<Center, Center> = {
  rows: (db) => db.select(projection).from(centers).$dynamic(),
  count: (db) => db.select({ n: count() }).from(centers).$dynamic(),
  scope: (factoryId) => eq(centers.factoryId, factoryId),
  sortColumns: {
    id: centers.id,
    name: centers.name,
    created_at: centers.createdAt,
    updated_at: centers.updatedAt,
  },
  defaultSort: { col: "id", ascending: false },
  idColumn: centers.id,
  idFilters: {},
  enumFilters: {},
  textIdFilters: {},
  dateColumn: centers.createdAt,
  search: { text: [centers.name], integer: [centers.id], numeric: [], relations: [] },
  toRow: (raw) => raw,
};
