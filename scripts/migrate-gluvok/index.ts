/**
 * One-time migration of gluvok data into an empty local janus D1 database.
 *
 *   node scripts/migrate-gluvok/index.ts --dry-run              # counts and problems, writes nothing
 *   node scripts/migrate-gluvok/index.ts [--port 5173] [--out <dir>]
 *   pnpm exec void db execute --file <dir>/gluvok-migration.sql
 *
 * Needs GLUVOK_SUPABASE_URL (https) and GLUVOK_SUPABASE_SECRET_KEY. The real run copies photos
 * through the dev-only `PUT /api/seed-photos`, so `pnpm dev` must be running on --port.
 * Local only: --remote is refused.
 */

import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import * as z from "zod";
import { isEmpty } from "../sql.ts";
import { type GluvokData, toSql, transform } from "./transform.ts";

const BUCKET = "gluvok";
const PAGE_SIZE = 1000;
const PHOTO_WORKERS = 8;
const SQL_FILE = "gluvok-migration.sql";
const KEYS_FILE = "gluvok-migration-keys.txt";
const REPO = resolve(import.meta.dirname, "../..");

const envSchema = z.object({
  GLUVOK_SUPABASE_URL: z.url({
    protocol: /^https$/,
    error: "GLUVOK_SUPABASE_URL must be an https URL",
  }),
  GLUVOK_SUPABASE_SECRET_KEY: z
    .string({ error: "GLUVOK_SUPABASE_SECRET_KEY is required" })
    .min(1, { error: "GLUVOK_SUPABASE_SECRET_KEY is required" }),
});

const argsSchema = z.object({
  "dry-run": z.boolean().default(false),
  port: z.coerce
    .number()
    .int()
    .min(1)
    .max(65535, { error: "--port must be 1-65535" })
    .default(5173),
  out: z.string().min(1).optional(),
});

type Gluvok = { url: string; headers: Record<string, string> };
type Copy = { sourcePath: string; key: string };

/** A GET to gluvok; redirects are refused so the secret key never follows one elsewhere. */
async function gluvokGet(gluvok: Gluvok, path: string): Promise<Response> {
  const response = await fetch(`${gluvok.url}${path}`, {
    headers: gluvok.headers,
    redirect: "error",
  });
  if (!response.ok) throw new Error(`GET ${path.split("?")[0]}: HTTP ${response.status}`);
  return response;
}

async function fetchAll<T>(gluvok: Gluvok, table: string, columns: string): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const query = new URLSearchParams({
      select: columns,
      order: "id",
      offset: String(offset),
      limit: String(PAGE_SIZE),
    });
    const page: unknown = await (await gluvokGet(gluvok, `/rest/v1/${table}?${query}`)).json();
    if (!Array.isArray(page)) throw new Error(`${table}: the response is not a list of rows`);
    rows.push(...(page as T[]));
    if (page.length < PAGE_SIZE) return rows;
  }
}

async function readGluvok(gluvok: Gluvok): Promise<GluvokData> {
  const [factories, centers, users, entries, weighments] = await Promise.all([
    fetchAll<GluvokData["factories"][number]>(
      gluvok,
      "factories",
      "id,name,receipt_images_per_row,api_key,created_at,updated_at",
    ),
    fetchAll<GluvokData["centers"][number]>(
      gluvok,
      "centers",
      "id,name,factory_id,created_at,updated_at",
    ),
    fetchAll<GluvokData["users"][number]>(
      gluvok,
      "users",
      "id,username,password_hash,name,role,factory_id,created_at,updated_at,deleted_at",
    ),
    fetchAll<GluvokData["entries"][number]>(
      gluvok,
      "entries",
      "id,vehicle_number,weight,status,center_id,created_by,images,created_at,updated_at,deleted_at",
    ),
    fetchAll<GluvokData["weighments"][number]>(
      gluvok,
      "weighments",
      "id,in_entry_id,out_entry_id,created_at,updated_at,deleted_at",
    ),
  ]);
  return { factories, centers, users, entries, weighments };
}

async function copyPhotos(gluvok: Gluvok, port: number, copies: Copy[]) {
  const queue = [...copies];
  let done = 0;
  const worker = async () => {
    for (let copy = queue.shift(); copy; copy = queue.shift()) {
      const source = copy.sourcePath.split("/").map(encodeURIComponent).join("/");
      const photo = await gluvokGet(gluvok, `/storage/v1/object/${BUCKET}/${source}`);
      const put = await fetch(
        `http://localhost:${port}/api/seed-photos?key=${encodeURIComponent(copy.key)}`,
        {
          method: "PUT",
          headers: {
            "content-type": photo.headers.get("content-type") ?? "application/octet-stream",
          },
          body: await photo.arrayBuffer(),
          redirect: "error",
        },
      );
      if (!put.ok) throw new Error(`PUT ${copy.key}: HTTP ${put.status}`);
      done++;
      if (done % 100 === 0) console.log(`   ${done}/${copies.length}`);
    }
  };
  await Promise.all(Array.from({ length: PHOTO_WORKERS }, worker));
}

const isInsideRepo = (dir: string) => {
  const rel = relative(REPO, resolve(dir));
  return rel.split(sep)[0] !== ".." && !isAbsolute(rel);
};

function keysText(result: Awaited<ReturnType<typeof transform>>): string {
  return [
    "User one-time passwords (janus cannot verify gluvok's argon2 hashes; give each user theirs):",
    ...result.newUserPasswords.map((p) => `  ${p.username}: ${p.password}`),
    "",
    "Center API keys (janus stores only their SHA-256 hash; configure each device with its key):",
    ...result.newCenterKeys.map((k) => `  center ${k.centerId} "${k.centerName}": ${k.apiKey}`),
    "",
    "Factory API keys created because gluvok had none (existing keys keep working):",
    ...result.newFactoryKeys.map((k) => `  factory ${k.factoryId}: ${k.apiKey}`),
    "",
  ].join("\n");
}

async function run(
  argv: readonly string[],
  env: Record<string, string | undefined>,
): Promise<number> {
  if (argv.includes("--remote")) {
    console.error("❌ --remote is refused: this migration only loads the local database.");
    return 1;
  }
  const { values } = parseArgs({
    args: [...argv],
    options: {
      "dry-run": { type: "boolean" },
      port: { type: "string" },
      out: { type: "string" },
    },
  });
  const args = argsSchema.safeParse(values);
  const config = envSchema.safeParse(env);
  if (!args.success || !config.success) {
    console.error("❌ Configuration error:");
    if (!args.success) console.error(z.prettifyError(args.error));
    if (!config.success) console.error(z.prettifyError(config.error));
    return 1;
  }
  const { "dry-run": dryRun, port, out } = args.data;
  if (out !== undefined && isInsideRepo(out)) {
    console.error("❌ --out must be outside the repo: the keys file holds passwords and keys.");
    return 1;
  }
  if (!dryRun && !isEmpty({ remote: false })) {
    console.error("❌ The local database is not empty. Reset it, then run again.");
    return 1;
  }

  const key = config.data.GLUVOK_SUPABASE_SECRET_KEY;
  const url = config.data.GLUVOK_SUPABASE_URL.replace(/\/+$/, "");
  const gluvok = { url, headers: { apikey: key, Authorization: `Bearer ${key}` } };

  console.log("🔍 Reading gluvok...");
  const data = await readGluvok(gluvok);
  const result = await transform(data, {
    gluvokImagePrefix: `${url}/storage/v1/object/public/${BUCKET}/`,
  });

  console.log("\n📋 Rows to load into janus:");
  for (const [table, rows] of Object.entries(result.data)) {
    console.log(`   ${table.padEnd(22)} ${rows.length}`);
  }
  console.log(`   ${"photos to copy".padEnd(22)} ${result.photoCopies.length}`);
  const hardware = data.users.length - result.data.user.length - result.skippedDeletedUsers;
  console.log(
    `   skipped: ${hardware} hardware user(s), ${result.skippedDeletedUsers} deleted user(s) no entry references`,
  );
  if (result.errors.length > 0) {
    console.error(`\n❌ ${result.errors.length} problem(s). Fix them in gluvok and run again:`);
    for (const error of result.errors) console.error(`   • ${error}`);
    return 1;
  }
  console.log("\n✅ No problems found.");
  if (dryRun) return 0;

  console.log(`\n🖼  Copying ${result.photoCopies.length} photo(s) to local R2...`);
  await copyPhotos(gluvok, port, result.photoCopies);

  const dir = out ?? mkdtempSync(join(tmpdir(), "gluvok-migration-"));
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  // "wx": never overwrite an earlier run's files; mode applies because the file is new
  const sqlFile = join(dir, SQL_FILE);
  writeFileSync(sqlFile, `BEGIN;\n${toSql(result.data).join("\n")}\nCOMMIT;\n`, {
    flag: "wx",
    mode: 0o600,
  });
  writeFileSync(join(dir, KEYS_FILE), keysText(result), { flag: "wx", mode: 0o600 });

  console.log(
    `\n📝 Wrote ${SQL_FILE} and ${KEYS_FILE} (${result.newUserPasswords.length} password(s), ` +
      `${result.newCenterKeys.length} center key(s), ${result.newFactoryKeys.length} factory key(s)) to ${dir}`,
  );
  console.log("   Load the SQL into the local database:");
  console.log(`   pnpm exec void db execute --file ${sqlFile}`);
  return 0;
}

/** Runs the migration and returns the exit code. Secrets go only to the 0600 keys file. */
export async function main(
  argv: readonly string[],
  env: Record<string, string | undefined>,
): Promise<number> {
  try {
    return await run(argv, env);
  } catch (error) {
    // Our own messages name a table, path or HTTP status only, never the key or a response body
    console.error(
      `❌ Migration failed: ${error instanceof Error ? error.message : "unknown error"}`,
    );
    return 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2), process.env);
}
