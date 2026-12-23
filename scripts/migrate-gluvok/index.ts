/**
 * One-time migration of gluvok data into an empty janus database.
 *
 *   node scripts/migrate-gluvok/index.ts --dry-run   # report only, writes nothing
 *   node scripts/migrate-gluvok/index.ts             # copies photos, writes the SQL and keys files
 *   psql "$JANUS_DB_URL" -v ON_ERROR_STOP=1 -f gluvok-migration.sql
 *
 * Needs GLUVOK_SUPABASE_URL and GLUVOK_SUPABASE_SECRET_KEY next to janus's own Supabase variables.
 */

import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";
import * as z from "zod";
import { parseEnv } from "../parse-or-exit.ts";
import { STORAGE_BUCKET, supabase } from "../supabase.ts";
import { toSql } from "./to-sql.ts";
import { transform } from "./transform.ts";
import type { GluvokData } from "./types.ts";

const GLUVOK_BUCKET = "gluvok";
const SQL_FILE = "gluvok-migration.sql";
const KEYS_FILE = "gluvok-migration-keys.txt";

const env = parseEnv(
  z.object({
    GLUVOK_SUPABASE_URL: z.url({ error: "GLUVOK_SUPABASE_URL must be a valid URL" }),
    GLUVOK_SUPABASE_SECRET_KEY: z
      .string()
      .min(1, { error: "GLUVOK_SUPABASE_SECRET_KEY is required" }),
  }),
);

const gluvok = createClient(env.GLUVOK_SUPABASE_URL, env.GLUVOK_SUPABASE_SECRET_KEY);

async function fetchAll<T>(table: string, columns: string): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await gluvok
      .from(table)
      .select(columns)
      .order("id")
      .range(from, from + 999);
    if (error) throw new Error(`${table}: ${error.message}`);
    rows.push(...(data as T[]));
    if (data.length < 1000) return rows;
  }
}

async function copyImages(paths: string[]) {
  let done = 0;
  const queue = [...paths];
  const worker = async () => {
    for (let path = queue.shift(); path !== undefined; path = queue.shift()) {
      const { data: file, error: downloadError } = await gluvok.storage
        .from(GLUVOK_BUCKET)
        .download(path);
      if (downloadError) throw new Error(`download ${path}: ${downloadError.message}`);
      const { error: uploadError } = await supabase.storage
        .from(STORAGE_BUCKET)
        .upload(path, file, { contentType: file.type, upsert: true });
      if (uploadError) throw new Error(`upload ${path}: ${uploadError.message}`);
      done++;
      if (done % 100 === 0) console.log(`   ${done}/${paths.length}`);
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");

  console.log("🔍 Reading gluvok...");
  const [factories, centers, users, entries, weighments] = await Promise.all([
    fetchAll<GluvokData["factories"][number]>(
      "factories",
      "id, name, receipt_images_per_row, api_key, created_at, updated_at, deleted_at",
    ),
    fetchAll<GluvokData["centers"][number]>(
      "centers",
      "id, name, factory_id, created_at, updated_at, deleted_at",
    ),
    fetchAll<GluvokData["users"][number]>(
      "users",
      "id, username, password_hash, name, role, factory_id, created_at, updated_at, deleted_at",
    ),
    fetchAll<GluvokData["entries"][number]>(
      "entries",
      "id, vehicle_number, detected_vehicle_number, weight, status, center_id, created_by, images, created_at, updated_at, deleted_at",
    ),
    fetchAll<GluvokData["weighments"][number]>(
      "weighments",
      "id, in_entry_id, out_entry_id, created_at, updated_at, deleted_at",
    ),
  ]);

  const result = transform(
    { factories, centers, users, entries, weighments },
    {
      gluvokImagePrefix: `${env.GLUVOK_SUPABASE_URL.replace(/\/$/, "")}/storage/v1/object/public/${GLUVOK_BUCKET}/`,
      janusImageUrl: (path) =>
        supabase.storage.from(STORAGE_BUCKET).getPublicUrl(path).data.publicUrl,
    },
  );

  console.log("\n📋 Rows to load into janus:");
  for (const [table, rows] of Object.entries(result.data)) {
    console.log(`   ${table.padEnd(22)} ${rows.length}`);
  }
  console.log(`   ${"photos to copy".padEnd(22)} ${result.imagePaths.length}`);
  const { skippedDeleted, lockedFactoryIds, lockedCenterIds } = result;
  const hardwareUsers = users.length - result.data.users.length - skippedDeleted.users;
  console.log(
    `   skipped: ${hardwareUsers} hardware user(s), all sessions and factory_processed_* rows, and deleted rows nothing references: ${skippedDeleted.factories} factories, ${skippedDeleted.centers} centers, ${skippedDeleted.users} users`,
  );
  if (lockedFactoryIds.length > 0 || lockedCenterIds.length > 0) {
    console.log(
      `   deleted but kept, because records reference them, with their API keys disabled: factories [${lockedFactoryIds.join(", ")}], centers [${lockedCenterIds.join(", ")}]`,
    );
  }

  if (result.errors.length > 0) {
    console.error(`\n❌ ${result.errors.length} problem(s). Fix them in gluvok and run again:`);
    for (const error of result.errors) console.error(`   • ${error}`);
    process.exit(1);
  }
  console.log("\n✅ No problems found.");

  if (dryRun) return;

  console.log(`\n🖼  Copying photos to the '${STORAGE_BUCKET}' bucket...`);
  await copyImages(result.imagePaths);

  fs.writeFileSync(SQL_FILE, toSql(result.data));
  const keyLines = [
    "Center API keys (janus stores only their SHA-256 hash; configure each device with its key):",
    ...result.newCenterKeys.map((k) => `  center ${k.centerId} "${k.centerName}": ${k.apiKey}`),
    "",
    "Factory API keys created because gluvok had none (existing keys keep working):",
    ...result.newFactoryKeys.map((k) => `  factory ${k.factoryId}: ${k.apiKey}`),
    "",
  ];
  fs.writeFileSync(KEYS_FILE, keyLines.join("\n"));

  console.log(`\n📝 Wrote ${SQL_FILE} and ${KEYS_FILE}. Run the SQL against janus:`);
  console.log(`   psql "$JANUS_DB_URL" -v ON_ERROR_STOP=1 -f ${SQL_FILE}`);
}

main().catch((err) => {
  console.error("❌ Migration failed:", err);
  process.exit(1);
});
