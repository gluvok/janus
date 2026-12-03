/**
 * Pure mapping from gluvok rows to janus rows. No I/O, so it can be unit tested.
 * Every rule violation is collected in `errors`; the caller stops if there are any.
 */

import crypto from "node:crypto";

const NO_PLATE = "NO_PLATE_DETECTED";

/**
 * Password hash for a user that was deleted but is kept because records reference it. It hashes
 * a random secret that was thrown away, so no password matches it and nobody can sign in.
 * migrations/2026-12-03_users_hard_delete.sql uses the same value.
 */
export const LOCKED_PASSWORD_HASH =
  "$argon2id$v=19$m=65536,t=3,p=4$EOiaJ3eSReZTkdLZGNg+tw$9t72VlFnNOzyfq6wapqZHoL747wT5lDhGQWAar3kJNY";

// gluvok rows as PostgREST returns them
type GluvokFactory = {
  id: number;
  name: string;
  receipt_images_per_row: number;
  api_key: string | null;
  created_at: string;
  updated_at: string;
};
type GluvokCenter = {
  id: number;
  name: string;
  factory_id: number;
  created_at: string;
  updated_at: string;
};
type GluvokUser = {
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
  weight: number;
  status: "pending" | "approved" | "rejected";
  center_id: number;
  created_by: number;
  images: string[] | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};
type GluvokWeighment = {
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

type EntryType = "in" | "out" | "void";
type WeighmentType = "inbound" | "outbound" | "void";

type JanusData = {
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
type Weighment = {
  id: number;
  in_entry_id: number;
  out_entry_id: number;
  gross: number;
  tare: number;
  type: WeighmentType;
  created_at: string;
  updated_at: string;
};

type TransformOptions = {
  /** e.g. https://<gluvok>.supabase.co/storage/v1/object/public/gluvok/ */
  gluvokImagePrefix: string;
  /** Public URL of a path in janus's bucket */
  janusImageUrl: (path: string) => string;
};

type TransformResult = {
  data: JanusData;
  /** Storage paths to copy from the gluvok bucket to the janus bucket */
  imagePaths: string[];
  /** Keys created here, to show once (janus stores only their SHA-256 hash) */
  newFactoryKeys: { factoryId: number; apiKey: string }[];
  newCenterKeys: { centerId: number; centerName: string; apiKey: string }[];
  /** Deleted gluvok users that no manual entry references, so they are left out */
  skippedDeletedUsers: number;
  errors: string[];
};

const nameOk = (value: string) => {
  const length = value.trim().length;
  return length >= 3 && length <= 50;
};

const sha256 = (value: string) => crypto.createHash("sha256").update(value).digest("hex");

export function normalizePlate(raw: string): string {
  return raw.toUpperCase().replace(/[\s-]/g, "");
}

/** UUIDv7 whose first 48 bits are `createdAt` in epoch ms, as janus's trigger expects */
export function uuidv7At(createdAt: string): string {
  const bytes = crypto.randomBytes(16);
  bytes.writeUIntBE(new Date(createdAt).getTime(), 0, 6);
  bytes[6] = (bytes[6] & 0x0f) | 0x70;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function transform(gluvok: GluvokData, options: TransformOptions): TransformResult {
  const errors: string[] = [];
  const newFactoryKeys: TransformResult["newFactoryKeys"] = [];
  const newCenterKeys: TransformResult["newCenterKeys"] = [];
  const imagePaths = new Set<string>();

  const factories = gluvok.factories.map((f) => {
    if (!nameOk(f.name)) errors.push(`factory ${f.id}: name "${f.name}" is not 3-50 characters`);
    // Hashing the existing key keeps it working for the factory's API clients
    let apiKey = f.api_key ?? "";
    if (apiKey.trim() === "") {
      apiKey = crypto.randomBytes(16).toString("hex");
      newFactoryKeys.push({ factoryId: f.id, apiKey });
    }
    return {
      id: f.id,
      name: f.name,
      receipt_images_per_row: Math.min(Math.max(f.receipt_images_per_row, 1), 2),
      api_key_hash: sha256(apiKey),
      created_at: f.created_at,
      updated_at: f.updated_at,
    };
  });

  const seenCenterNames = new Set<string>();
  const centers = gluvok.centers.map((c) => {
    if (!nameOk(c.name)) errors.push(`center ${c.id}: name "${c.name}" is not 3-50 characters`);
    const key = `${c.factory_id}|${c.name}`;
    if (seenCenterNames.has(key)) {
      errors.push(`center ${c.id}: name "${c.name}" is used twice in factory ${c.factory_id}`);
    }
    seenCenterNames.add(key);
    const rawKey = crypto.randomBytes(32).toString("hex");
    newCenterKeys.push({ centerId: c.id, centerName: c.name, apiKey: rawKey });
    return {
      id: c.id,
      factory_id: c.factory_id,
      name: c.name,
      api_key_hash: sha256(rawKey),
      created_at: c.created_at,
      updated_at: c.updated_at,
    };
  });

  const hardwareUserIds = new Set(
    gluvok.users.filter((u) => u.role === "hardware").map((u) => u.id),
  );
  const users: JanusData["users"] = [];
  // janus has no soft delete: a deleted user is left out, or locked if manual entries reference it
  const manualCreatorIds = new Set(
    gluvok.entries.filter((e) => !hardwareUserIds.has(e.created_by)).map((e) => e.created_by),
  );
  let skippedDeletedUsers = 0;
  for (const u of gluvok.users) {
    if (u.role === "hardware") continue;
    if (u.deleted_at && !manualCreatorIds.has(u.id)) {
      skippedDeletedUsers++;
      continue;
    }
    if (!nameOk(u.username)) {
      errors.push(`user ${u.id}: username "${u.username}" is not 3-50 characters`);
    }
    if (!nameOk(u.name)) errors.push(`user ${u.id}: name "${u.name}" is not 3-50 characters`);
    users.push({
      id: u.id,
      factory_id: u.factory_id,
      username: u.username,
      password_hash: u.deleted_at ? LOCKED_PASSWORD_HASH : u.password_hash,
      name: u.name,
      role: u.role,
      created_at: u.created_at,
      updated_at: u.updated_at,
    });
  }

  const isAutomatic = (e: GluvokEntry) => hardwareUserIds.has(e.created_by);
  const entryById = new Map(gluvok.entries.map((e) => [e.id, e]));

  // Entry types: void if deleted or rejected, otherwise "in" until a weighment says otherwise
  const entryType = new Map<number, EntryType>(
    gluvok.entries.map((e) => [e.id, e.deleted_at || e.status === "rejected" ? "void" : "in"]),
  );
  const plateById = new Map<number, string>();
  for (const e of gluvok.entries) {
    const automatic = isAutomatic(e);
    let plate = normalizePlate(e.vehicle_number);
    if (automatic && (plate === "" || plate === NO_PLATE)) plate = NO_PLATE;
    if (plate !== NO_PLATE && (plate.length < 8 || plate.length > 11)) {
      errors.push(
        `entry ${e.id} (${automatic ? "automatic" : "manual"}): plate "${e.vehicle_number}" is not 8-11 characters after normalizing`,
      );
    }
    plateById.set(e.id, plate);
  }

  const automaticWeighments: Weighment[] = [];
  const manualWeighments: Weighment[] = [];
  for (const w of gluvok.weighments) {
    const inEntry = entryById.get(w.in_entry_id);
    const outEntry = entryById.get(w.out_entry_id);
    if (!inEntry || !outEntry) {
      errors.push(`weighment ${w.id}: entry ${w.in_entry_id} or ${w.out_entry_id} not found`);
      continue;
    }
    if (isAutomatic(inEntry) !== isAutomatic(outEntry)) {
      errors.push(
        `weighment ${w.id}: pairs an automatic and a manual entry (${w.in_entry_id}, ${w.out_entry_id})`,
      );
      continue;
    }
    const inWeight = Number(inEntry.weight);
    const outWeight = Number(outEntry.weight);
    const isVoid =
      Boolean(w.deleted_at) ||
      entryType.get(inEntry.id) === "void" ||
      entryType.get(outEntry.id) === "void" ||
      inWeight === outWeight;
    if (
      !isVoid &&
      (plateById.get(inEntry.id) === NO_PLATE || plateById.get(outEntry.id) === NO_PLATE)
    ) {
      errors.push(`weighment ${w.id}: pairs an entry with no plate`);
    }
    entryType.set(inEntry.id, isVoid ? "void" : "in");
    entryType.set(outEntry.id, isVoid ? "void" : "out");
    const weighment: Weighment = {
      id: w.id,
      in_entry_id: w.in_entry_id,
      out_entry_id: w.out_entry_id,
      gross: Math.max(inWeight, outWeight),
      tare: Math.min(inWeight, outWeight),
      type: isVoid ? "void" : inWeight > outWeight ? "inbound" : "outbound",
      created_at: w.created_at,
      updated_at: w.updated_at,
    };
    (isAutomatic(inEntry) ? automaticWeighments : manualWeighments).push(weighment);
  }

  const rewriteImages = (e: GluvokEntry) =>
    (e.images ?? []).map((url) => {
      if (!url.startsWith(options.gluvokImagePrefix)) {
        errors.push(`entry ${e.id}: image "${url}" is not in the gluvok bucket`);
        return url;
      }
      const path = decodeURIComponent(url.slice(options.gluvokImagePrefix.length));
      imagePaths.add(path);
      return options.janusImageUrl(path);
    });

  const automaticEntries: JanusData["automatic_entries"] = [];
  const manualEntries: JanusData["manual_entries"] = [];
  for (const e of gluvok.entries) {
    const common = {
      id: e.id,
      center_id: e.center_id,
      vehicle_number: plateById.get(e.id) ?? e.vehicle_number,
      weight: Number(e.weight),
      type: entryType.get(e.id) ?? "in",
      images: rewriteImages(e),
      created_at: e.created_at,
      updated_at: e.updated_at,
    };
    if (isAutomatic(e)) {
      automaticEntries.push({ ...common, idempotency_key: uuidv7At(e.created_at) });
    } else {
      manualEntries.push({ ...common, creator_id: e.created_by });
    }
  }

  return {
    data: {
      factories,
      centers,
      users,
      automatic_entries: automaticEntries,
      manual_entries: manualEntries,
      automatic_weighments: automaticWeighments,
      manual_weighments: manualWeighments,
    },
    imagePaths: [...imagePaths],
    newFactoryKeys,
    newCenterKeys,
    skippedDeletedUsers,
    errors,
  };
}

function sqlValue(value: unknown): string {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "number") return String(value);
  if (Array.isArray(value)) {
    return value.length === 0 ? "'{}'::text[]" : `ARRAY[${value.map(sqlValue).join(", ")}]::text[]`;
  }
  return `'${String(value).replace(/'/g, "''")}'`;
}

const TABLE_ORDER = [
  "factories",
  "centers",
  "users",
  "automatic_entries",
  "manual_entries",
  "automatic_weighments",
  "manual_weighments",
] as const;

// Triggers that would overwrite created_at, gross/tare/type or entry types on insert
const TRIGGER_TABLES = ["automatic_entries", "automatic_weighments", "manual_weighments"];

/** One transaction that loads `data` into an empty janus database */
export function toSql(data: JanusData): string {
  const lines = [
    "-- Generated by scripts/migrate-gluvok. Contains password hashes and API keys: do not commit.",
    "BEGIN;",
    "",
    "DO $$",
    "BEGIN",
    `  IF EXISTS (SELECT 1 FROM factories) OR EXISTS (SELECT 1 FROM centers) OR EXISTS (SELECT 1 FROM users)`,
    `     OR EXISTS (SELECT 1 FROM automatic_entries) OR EXISTS (SELECT 1 FROM manual_entries) THEN`,
    "    RAISE EXCEPTION 'janus database is not empty; migration expects a fresh schema';",
    "  END IF;",
    "END $$;",
    "",
    ...TRIGGER_TABLES.map((t) => `ALTER TABLE ${t} DISABLE TRIGGER USER;`),
  ];

  for (const table of TABLE_ORDER) {
    const rows = data[table] as Record<string, unknown>[];
    if (rows.length === 0) continue;
    const columns = Object.keys(rows[0]);
    for (let i = 0; i < rows.length; i += 500) {
      const values = rows
        .slice(i, i + 500)
        .map((row) => `  (${columns.map((c) => sqlValue(row[c])).join(", ")})`);
      lines.push(
        "",
        `INSERT INTO ${table} (${columns.join(", ")}) VALUES`,
        `${values.join(",\n")};`,
      );
    }
  }

  lines.push(
    "",
    ...TRIGGER_TABLES.map((t) => `ALTER TABLE ${t} ENABLE TRIGGER USER;`),
    "",
    "SELECT reset_all_sequences();",
    "",
    "COMMIT;",
    "",
  );
  return lines.join("\n");
}
