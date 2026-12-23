/**
 * Pure mapping from gluvok rows to janus rows. No I/O, so it can be unit tested.
 * Every rule violation is collected in `errors`; the caller stops if there are any.
 */

import { newApiKey, sha256Hex } from "../../lib/auth/hash.ts";
import { type EntryType, NO_PLATE_DETECTED } from "../../lib/schemas/entries/schemas.ts";
import { usernameSchema } from "../../lib/schemas/users.ts";
import { apiKeySchema, normalizeVehicleNumber } from "../../lib/validation/helpers.ts";
import { uuidv7At } from "../crypto.ts";
import type {
  GluvokData,
  GluvokEntry,
  JanusData,
  TransformOptions,
  TransformResult,
  Weighment,
} from "./types.ts";

/**
 * Password hash for a user that was deleted but is kept because records reference it. It hashes
 * a random secret that was thrown away, so no password matches it and nobody can sign in.
 */
export const LOCKED_PASSWORD_HASH =
  "$argon2id$v=19$m=65536,t=3,p=4$EOiaJ3eSReZTkdLZGNg+tw$9t72VlFnNOzyfq6wapqZHoL747wT5lDhGQWAar3kJNY";

const nameOk = (value: string) => {
  const length = value.trim().length;
  return length >= 3 && length <= 50;
};

export function transform(gluvok: GluvokData, options: TransformOptions): TransformResult {
  const errors: string[] = [];
  const newFactoryKeys: TransformResult["newFactoryKeys"] = [];
  const newCenterKeys: TransformResult["newCenterKeys"] = [];
  const imagePaths = new Set<string>();

  const hardwareUserIds = new Set(
    gluvok.users.filter((u) => u.role === "hardware").map((u) => u.id),
  );
  // janus has no soft delete: a deleted row is left out, or locked if a migrated row references it
  const manualCreatorIds = new Set(
    gluvok.entries.filter((e) => !hardwareUserIds.has(e.created_by)).map((e) => e.created_by),
  );
  const janusUsers = gluvok.users.flatMap(({ role, ...u }) =>
    role === "hardware" ? [] : [{ ...u, role }],
  );
  const keptUsers = janusUsers.filter((u) => !u.deleted_at || manualCreatorIds.has(u.id));
  const usedCenterIds = new Set(gluvok.entries.map((e) => e.center_id));
  const keptCenters = gluvok.centers.filter((c) => !c.deleted_at || usedCenterIds.has(c.id));
  const usedFactoryIds = new Set([...keptUsers, ...keptCenters].map((row) => row.factory_id));
  const keptFactories = gluvok.factories.filter((f) => !f.deleted_at || usedFactoryIds.has(f.id));

  const factories = keptFactories.map((f) => {
    if (!nameOk(f.name)) errors.push(`factory ${f.id}: name "${f.name}" is not 3-50 characters`);
    // Hashing the existing key keeps it working for the factory's API clients, but only if
    // /api/v1 would accept it; it trims the key before hashing, so the hash is of the trimmed key.
    let apiKey = f.api_key?.trim() ?? "";
    if (f.deleted_at) {
      // A key nobody has: gluvok refuses a deleted factory's key, so it must not work here.
      apiKey = newApiKey();
    } else if (apiKey === "") {
      apiKey = newApiKey();
      newFactoryKeys.push({ factoryId: f.id, apiKey });
    } else if (!apiKeySchema.safeParse(apiKey).success) {
      errors.push(
        `factory ${f.id}: api_key is not 64 lowercase hex characters, so /api/v1 would reject it`,
      );
    }
    return {
      id: f.id,
      name: f.name,
      receipt_images_per_row: Math.min(Math.max(f.receipt_images_per_row, 1), 2),
      api_key_hash: sha256Hex(apiKey),
      created_at: f.created_at,
      updated_at: f.updated_at,
    };
  });

  const seenCenterNames = new Set<string>();
  const centers = keptCenters.map((c) => {
    if (!nameOk(c.name)) errors.push(`center ${c.id}: name "${c.name}" is not 3-50 characters`);
    const key = `${c.factory_id}|${c.name}`;
    if (seenCenterNames.has(key)) {
      errors.push(`center ${c.id}: name "${c.name}" is used twice in factory ${c.factory_id}`);
    }
    seenCenterNames.add(key);
    const rawKey = newApiKey();
    if (!c.deleted_at) newCenterKeys.push({ centerId: c.id, centerName: c.name, apiKey: rawKey });
    return {
      id: c.id,
      factory_id: c.factory_id,
      name: c.name,
      api_key_hash: sha256Hex(rawKey),
      created_at: c.created_at,
      updated_at: c.updated_at,
    };
  });

  const users: JanusData["users"] = [];
  for (const u of keptUsers) {
    if (!nameOk(u.username)) {
      errors.push(`user ${u.id}: username "${u.username}" is not 3-50 characters`);
    } else if (!u.deleted_at && usernameSchema.safeParse(u.username).data !== u.username) {
      errors.push(`user ${u.id}: username "${u.username}" is not one the login form accepts`);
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
    let plate = normalizeVehicleNumber(e.vehicle_number);
    if (automatic && plate === "") plate = NO_PLATE_DETECTED;
    if (!(automatic && plate === NO_PLATE_DETECTED) && (plate.length < 8 || plate.length > 11)) {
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
      (plateById.get(inEntry.id) === NO_PLATE_DETECTED ||
        plateById.get(outEntry.id) === NO_PLATE_DETECTED)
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

  // In janus a live automatic entry with updated_at after created_at has had its one plate
  // correction. gluvok also moves updated_at on approval, so keep it only for a changed plate.
  const automaticUpdatedAt = (e: GluvokEntry) => {
    if (entryType.get(e.id) === "void") return e.updated_at;
    if (e.detected_vehicle_number === null) return e.created_at;
    const detected = normalizeVehicleNumber(e.detected_vehicle_number) || NO_PLATE_DETECTED;
    return detected === plateById.get(e.id) ? e.created_at : e.updated_at;
  };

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
      automaticEntries.push({
        ...common,
        updated_at: automaticUpdatedAt(e),
        idempotency_key: uuidv7At(e.created_at),
      });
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
    skippedDeleted: {
      factories: gluvok.factories.length - keptFactories.length,
      centers: gluvok.centers.length - keptCenters.length,
      users: janusUsers.length - keptUsers.length,
    },
    lockedFactoryIds: keptFactories.filter((f) => f.deleted_at).map((f) => f.id),
    lockedCenterIds: keptCenters.filter((c) => c.deleted_at).map((c) => c.id),
    errors,
  };
}
