/**
 * Pure mapping from gluvok rows to janus D1 rows. No I/O, so it can be unit tested.
 * Every rule violation is collected in `errors`; the caller stops if there are any.
 */

import crypto from "node:crypto";
import type * as schema from "../../db/schema.ts";
import { sha256Hex, uuidv7At } from "../crypto.ts";
import { type Row, insertSql } from "../sql.ts";
import { type StaffUser, sqlRows, staffRows } from "../users.ts";

export { uuidv7At };

const NO_PLATE = "NO_PLATE_DETECTED";
const PHOTO_EXTENSIONS = new Set(["jpg", "jpeg", "webp", "png"]);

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
type Weighment = typeof schema.manualWeighments.$inferInsert;

/** Rows by D1 table name. Gluvok values are plain data here, never `Raw` SQL. */
export type JanusData = {
  factories: (typeof schema.factories.$inferInsert)[];
  user: Row<"user">[];
  account: Row<"account">[];
  centers: (typeof schema.centers.$inferInsert)[];
  automatic_entries: (typeof schema.automaticEntries.$inferInsert)[];
  manual_entries: (typeof schema.manualEntries.$inferInsert)[];
  automatic_weighments: Weighment[];
  manual_weighments: Weighment[];
};

type TransformOptions = {
  /** e.g. https://<gluvok>.supabase.co/storage/v1/object/public/gluvok/ */
  gluvokImagePrefix: string;
};

type TransformResult = {
  data: JanusData;
  /** Gluvok bucket paths to copy, and the R2 key each one gets */
  photoCopies: { sourcePath: string; key: string }[];
  /** Keys and passwords created here, to show once (janus stores only hashes) */
  newFactoryKeys: { factoryId: number; apiKey: string }[];
  newCenterKeys: { centerId: number; centerName: string; apiKey: string }[];
  newUserPasswords: { username: string; password: string }[];
  /** Deleted gluvok users that no manual entry references, so they are left out */
  skippedDeletedUsers: number;
  errors: string[];
};

const nameOk = (value: string) => {
  const length = value.trim().length;
  return length >= 3 && length <= 50;
};

export function normalizePlate(raw: string): string {
  return raw.toUpperCase().replace(/[\s-]/g, "");
}

/** ms since epoch; an unparseable gluvok time is an error. */
function ms(value: string, what: string, errors: string[]): number {
  const time = Date.parse(value);
  if (Number.isNaN(time)) errors.push(`${what}: time "${value}" is not a date`);
  return Number.isNaN(time) ? 0 : time;
}

/** App tables keep ISO-8601 UTC text with ms, as their column defaults write it. */
const iso = (value: string, what: string, errors: string[]) =>
  new Date(ms(value, what, errors)).toISOString();

function mapFactories(gluvok: GluvokData, errors: string[]) {
  const newFactoryKeys: TransformResult["newFactoryKeys"] = [];
  const factories = gluvok.factories.map((f) => {
    const what = `factory ${f.id}`;
    if (!nameOk(f.name)) errors.push(`${what}: name "${f.name}" is not 3-50 characters`);
    // Hashing the existing key keeps it working for the factory's API clients
    let apiKey = f.api_key ?? "";
    if (apiKey.trim() === "") {
      apiKey = crypto.randomBytes(16).toString("hex");
      newFactoryKeys.push({ factoryId: f.id, apiKey });
    }
    return {
      id: f.id,
      name: f.name,
      receiptImagesPerRow: Math.min(Math.max(f.receipt_images_per_row, 1), 2),
      apiKeyHash: sha256Hex(apiKey),
      createdAt: iso(f.created_at, what, errors),
      updatedAt: iso(f.updated_at, what, errors),
    };
  });
  return { factories, newFactoryKeys };
}

function mapCenters(gluvok: GluvokData, factoryIds: Set<number>, errors: string[]) {
  const newCenterKeys: TransformResult["newCenterKeys"] = [];
  const seenCenterNames = new Set<string>();
  const centers = gluvok.centers.map((c) => {
    const what = `center ${c.id}`;
    if (!nameOk(c.name)) errors.push(`${what}: name "${c.name}" is not 3-50 characters`);
    if (!factoryIds.has(c.factory_id)) errors.push(`${what}: factory ${c.factory_id} not found`);
    const key = `${c.factory_id}|${c.name}`;
    if (seenCenterNames.has(key)) {
      errors.push(`${what}: name "${c.name}" is used twice in factory ${c.factory_id}`);
    }
    seenCenterNames.add(key);
    const rawKey = crypto.randomBytes(32).toString("hex");
    newCenterKeys.push({ centerId: c.id, centerName: c.name, apiKey: rawKey });
    return {
      id: c.id,
      factoryId: c.factory_id,
      name: c.name,
      apiKeyHash: sha256Hex(rawKey),
      createdAt: iso(c.created_at, what, errors),
      updatedAt: iso(c.updated_at, what, errors),
    };
  });
  return { centers, newCenterKeys };
}

/**
 * Better Auth rows for the kept users. Argon2 hashes cannot be verified by Better Auth, so every
 * user gets a new random password; only active users' passwords are listed, so a deleted user
 * that records still reference can never sign in.
 */
async function mapUsers(
  gluvok: GluvokData,
  manualCreatorIds: Set<number>,
  factoryIds: Set<number>,
  errors: string[],
) {
  const kept: GluvokUser[] = [];
  let skippedDeletedUsers = 0;
  const seenUsernames = new Set<string>();
  for (const u of gluvok.users) {
    if (u.role === "hardware") continue;
    if (u.deleted_at && !manualCreatorIds.has(u.id)) {
      skippedDeletedUsers++;
      continue;
    }
    if (!nameOk(u.username)) {
      errors.push(`user ${u.id}: username "${u.username}" is not 3-50 characters`);
    }
    if (seenUsernames.has(u.username.toLowerCase())) {
      errors.push(`user ${u.id}: username "${u.username}" is already used (ignoring case)`);
    }
    seenUsernames.add(u.username.toLowerCase());
    if (!nameOk(u.name)) errors.push(`user ${u.id}: name "${u.name}" is not 3-50 characters`);
    if (!factoryIds.has(u.factory_id)) {
      errors.push(`user ${u.id}: factory ${u.factory_id} not found`);
    }
    kept.push(u);
  }

  const input: (StaffUser & { listed: boolean })[] = kept.map((u) => ({
    username: u.username,
    name: u.name,
    role: u.role as StaffUser["role"],
    factoryId: u.factory_id,
    password: crypto.randomBytes(16).toString("base64url"),
    listed: !u.deleted_at,
  }));
  const staff = await staffRows(input);
  // staffRows keeps input order; keep gluvok's own dates (ms, F19).
  const dates = kept.map((u) => ({
    createdAt: ms(u.created_at, `user ${u.id}`, errors),
    updatedAt: ms(u.updated_at, `user ${u.id}`, errors),
  }));
  const rows = sqlRows({
    ...staff,
    user: staff.user.map((r, i) => ({ ...r, ...dates[i] })),
    account: staff.account.map((r, i) => ({ ...r, ...dates[i] })),
  });
  return {
    user: rows.user,
    account: rows.account,
    userIds: new Map(kept.map((u, i) => [u.id, staff.user[i].id])),
    newUserPasswords: input
      .filter((u) => u.listed)
      .map((u) => ({ username: u.username, password: u.password })),
    skippedDeletedUsers,
  };
}

/** Plates and weights, checked per entry; automatic entries may have no plate. */
function checkEntries(
  gluvok: GluvokData,
  isAutomatic: (e: GluvokEntry) => boolean,
  errors: string[],
) {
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
    const weight = Number(e.weight);
    if (!Number.isInteger(weight) || weight <= 0) {
      errors.push(`entry ${e.id}: weight ${e.weight} is not a positive whole number`);
    }
    plateById.set(e.id, plate);
  }
  return plateById;
}

function mapWeighments(
  gluvok: GluvokData,
  isAutomatic: (e: GluvokEntry) => boolean,
  plateById: Map<number, string>,
  errors: string[],
) {
  const entryById = new Map(gluvok.entries.map((e) => [e.id, e]));
  // Entry types: void if deleted or rejected, otherwise "in" until a weighment says otherwise
  const entryType = new Map<number, EntryType>(
    gluvok.entries.map((e) => [e.id, e.deleted_at || e.status === "rejected" ? "void" : "in"]),
  );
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
    (isAutomatic(inEntry) ? automaticWeighments : manualWeighments).push({
      id: w.id,
      inEntryId: w.in_entry_id,
      outEntryId: w.out_entry_id,
      gross: Math.max(inWeight, outWeight),
      tare: Math.min(inWeight, outWeight),
      type: isVoid ? "void" : inWeight > outWeight ? "inbound" : "outbound",
      createdAt: iso(w.created_at, `weighment ${w.id}`, errors),
      updatedAt: iso(w.updated_at, `weighment ${w.id}`, errors),
    });
  }
  return { automaticWeighments, manualWeighments, entryType };
}

/** R2 keys `<factoryId>/<uuid>.<ext>` for an entry's gluvok photo URLs. */
function photoKeyMapper(prefix: string, errors: string[]) {
  const keys = new Map<string, string>();
  const keyFor = (e: GluvokEntry, factoryId: number) =>
    (e.images ?? []).flatMap((url) => {
      if (!url.startsWith(prefix)) {
        errors.push(`entry ${e.id}: image "${url}" is not in the gluvok bucket`);
        return [];
      }
      let path: string;
      try {
        path = decodeURIComponent(url.slice(prefix.length));
      } catch {
        errors.push(`entry ${e.id}: image "${url}" has a malformed path`);
        return [];
      }
      // A `%2e%2e` URL decodes to `..`; the storage GET must never leave the bucket path
      if (path.split("/").some((s) => s === "" || s === "." || s === "..")) {
        errors.push(`entry ${e.id}: image "${url}" has an unsafe path`);
        return [];
      }
      const ext = /\.([^./]+)$/.exec(path)?.[1].toLowerCase() ?? "";
      if (!PHOTO_EXTENSIONS.has(ext)) {
        errors.push(`entry ${e.id}: image "${url}" is not jpg, jpeg, webp or png`);
        return [];
      }
      const id = `${factoryId}|${path}`;
      const key = keys.get(id) ?? `${factoryId}/${crypto.randomUUID()}.${ext}`;
      keys.set(id, key);
      return [key];
    });
  const photoCopies = () =>
    [...keys].map(([id, key]) => ({ sourcePath: id.slice(id.indexOf("|") + 1), key }));
  return { keyFor, photoCopies };
}

export async function transform(
  gluvok: GluvokData,
  options: TransformOptions,
): Promise<TransformResult> {
  const errors: string[] = [];
  const { factories, newFactoryKeys } = mapFactories(gluvok, errors);
  const factoryIds = new Set(gluvok.factories.map((f) => f.id));
  const { centers, newCenterKeys } = mapCenters(gluvok, factoryIds, errors);

  const hardwareUserIds = new Set(
    gluvok.users.filter((u) => u.role === "hardware").map((u) => u.id),
  );
  const isAutomatic = (e: GluvokEntry) => hardwareUserIds.has(e.created_by);
  // janus has no soft delete: a deleted user is left out, or kept if manual entries reference it
  const manualCreatorIds = new Set(
    gluvok.entries.filter((e) => !isAutomatic(e)).map((e) => e.created_by),
  );
  const users = await mapUsers(gluvok, manualCreatorIds, factoryIds, errors);

  const plateById = checkEntries(gluvok, isAutomatic, errors);
  const weighments = mapWeighments(gluvok, isAutomatic, plateById, errors);
  const photos = photoKeyMapper(options.gluvokImagePrefix, errors);
  const centerFactory = new Map(gluvok.centers.map((c) => [c.id, c.factory_id]));

  const automaticEntries: JanusData["automatic_entries"] = [];
  const manualEntries: JanusData["manual_entries"] = [];
  for (const e of gluvok.entries) {
    const factoryId = centerFactory.get(e.center_id);
    if (factoryId === undefined) errors.push(`entry ${e.id}: center ${e.center_id} not found`);
    const common = {
      id: e.id,
      centerId: e.center_id,
      vehicleNumber: plateById.get(e.id) ?? e.vehicle_number,
      weight: Number(e.weight),
      type: weighments.entryType.get(e.id) ?? "in",
      images: factoryId === undefined ? [] : photos.keyFor(e, factoryId),
      createdAt: iso(e.created_at, `entry ${e.id}`, errors),
      updatedAt: iso(e.updated_at, `entry ${e.id}`, errors),
    };
    if (isAutomatic(e)) {
      automaticEntries.push({ ...common, idempotencyKey: uuidv7At(e.created_at) });
      continue;
    }
    const creatorId = users.userIds.get(e.created_by);
    if (creatorId === undefined) errors.push(`entry ${e.id}: creator ${e.created_by} not found`);
    manualEntries.push({ ...common, creatorId: creatorId ?? "" });
  }

  return {
    data: {
      factories,
      user: users.user,
      account: users.account,
      centers,
      automatic_entries: automaticEntries,
      manual_entries: manualEntries,
      automatic_weighments: weighments.automaticWeighments,
      manual_weighments: weighments.manualWeighments,
    },
    photoCopies: photos.photoCopies(),
    newFactoryKeys,
    newCenterKeys,
    newUserPasswords: users.newUserPasswords,
    skippedDeletedUsers: users.skippedDeletedUsers,
    errors,
  };
}

/**
 * SQLite INSERTs that load `data` into an empty janus D1 database, in foreign key order.
 * Run them in one transaction (`runSql` wraps them locally); check `isEmpty` first.
 */
export function toSql(data: JanusData): string[] {
  return [
    ...insertSql("factories", data.factories),
    ...insertSql("user", data.user),
    ...insertSql("account", data.account),
    ...insertSql("centers", data.centers),
    ...insertSql("automatic_entries", data.automatic_entries),
    ...insertSql("manual_entries", data.manual_entries),
    ...insertSql("automatic_weighments", data.automatic_weighments),
    ...insertSql("manual_weighments", data.manual_weighments),
  ];
}
