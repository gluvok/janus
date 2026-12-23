// gluvok rows as PostgREST returns them, and the janus rows the migration produces.

import type { EntryType } from "../../lib/schemas/entries/schemas.ts";
import type { WeighmentType } from "../../lib/schemas/weighments/schemas.ts";

export type GluvokFactory = {
  id: number;
  name: string;
  receipt_images_per_row: number;
  api_key: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};
export type GluvokCenter = {
  id: number;
  name: string;
  factory_id: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};
export type GluvokUser = {
  id: number;
  username: string;
  password_hash: string;
  name: string;
  role: "admin" | "manager" | "operator" | "hardware";
  factory_id: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};
export type GluvokEntry = {
  id: number;
  vehicle_number: string;
  /** What the camera read; null for typed entries. */
  detected_vehicle_number: string | null;
  weight: number;
  status: "pending" | "approved" | "rejected";
  center_id: number;
  created_by: number;
  images: string[] | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};
export type GluvokWeighment = {
  id: number;
  in_entry_id: number;
  out_entry_id: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};
export type GluvokData = {
  factories: GluvokFactory[];
  centers: GluvokCenter[];
  users: GluvokUser[];
  entries: GluvokEntry[];
  weighments: GluvokWeighment[];
};

export type JanusData = {
  factories: {
    id: number;
    name: string;
    receipt_images_per_row: number;
    api_key_hash: string;
    created_at: string;
    updated_at: string;
  }[];
  centers: {
    id: number;
    factory_id: number;
    name: string;
    api_key_hash: string;
    created_at: string;
    updated_at: string;
  }[];
  users: {
    id: number;
    factory_id: number;
    username: string;
    password_hash: string;
    name: string;
    role: "admin" | "manager" | "operator";
    created_at: string;
    updated_at: string;
  }[];
  automatic_entries: {
    id: number;
    center_id: number;
    vehicle_number: string;
    weight: number;
    type: EntryType;
    images: string[];
    idempotency_key: string;
    created_at: string;
    updated_at: string;
  }[];
  manual_entries: {
    id: number;
    center_id: number;
    creator_id: number;
    vehicle_number: string;
    weight: number;
    type: EntryType;
    images: string[];
    created_at: string;
    updated_at: string;
  }[];
  automatic_weighments: Weighment[];
  manual_weighments: Weighment[];
};
export type Weighment = {
  id: number;
  in_entry_id: number;
  out_entry_id: number;
  gross: number;
  tare: number;
  type: WeighmentType;
  created_at: string;
  updated_at: string;
};

export type TransformOptions = {
  /** e.g. https://<gluvok>.supabase.co/storage/v1/object/public/gluvok/ */
  gluvokImagePrefix: string;
  /** Public URL of a path in janus's bucket */
  janusImageUrl: (path: string) => string;
};

export type TransformResult = {
  data: JanusData;
  /** Storage paths to copy from the gluvok bucket to the janus bucket */
  imagePaths: string[];
  /** Keys created here, to show once (janus stores only their SHA-256 hash) */
  newFactoryKeys: { factoryId: number; apiKey: string }[];
  newCenterKeys: { centerId: number; centerName: string; apiKey: string }[];
  /** Deleted gluvok rows that nothing migrated references, so they are left out */
  skippedDeleted: { factories: number; centers: number; users: number };
  /** Deleted gluvok rows kept because records reference them, with a key nobody has */
  lockedFactoryIds: number[];
  lockedCenterIds: number[];
  errors: string[];
};
