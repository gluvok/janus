import type { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { seedCenters } from "../scripts/test-seed/centers.ts";
import { seedChanges } from "../scripts/test-seed/changes.ts";
import { seedEntries } from "../scripts/test-seed/entries.ts";
import { seedFactories } from "../scripts/test-seed/factories.ts";
import { seedUsers } from "../scripts/test-seed/users.ts";
import { seedWeighments } from "../scripts/test-seed/weighments.ts";
import { createDatabase, createFactory } from "./helpers/database.ts";
import { pgliteSupabase } from "./helpers/pglite-supabase.ts";

const target = vi.hoisted(() => ({ client: null as unknown }));
vi.mock("../scripts/supabase.ts", () => ({
  SUPABASE_URL: "https://seed.invalid",
  get supabase() {
    return target.client;
  },
}));
vi.mock("../scripts/test-seed/photos.ts", async () => ({
  buildStoragePath: ({ factoryId, entryIndex, photoIndex }: Record<string, number>) =>
    `${factoryId}/${entryIndex}_${photoIndex}.jpg`,
  uploadPhotos: async () => ({ get: (path: string) => `https://photos.invalid/${path}` }),
}));

let db: PGlite;
beforeEach(async () => {
  db = await createDatabase();
  target.client = pgliteSupabase(db);
  vi.spyOn(console, "log").mockImplementation(() => {});
}, 60_000);
afterEach(() => db.close());

const usernames = async () =>
  (await db.query<{ username: string }>("SELECT username FROM users ORDER BY id")).rows.map(
    (row) => row.username,
  );

/** What scripts/test-seed/index.ts does without --clean. */
async function runTestSeed() {
  const factories = await seedFactories();
  const userMap = await seedUsers(factories);
  const centers = await seedCenters(factories);
  const ctx = { ...factories, ...centers, userMap };
  const entries = await seedEntries(ctx);
  await seedChanges({ ctx, entries, weighments: await seedWeighments(entries) });
}

test("onboarding skips an adminN username that someone who isn't an admin holds", async () => {
  const { id } = await createFactory(db, "Admin1");
  await db.query(
    `INSERT INTO users (factory_id, username, name, role, password_hash)
     VALUES ($1, 'admin2', 'Demoted Admin', 'operator', '$argon2id$v=19$m=65536,t=3,p=4$abc$def')`,
    [id],
  );
  vi.stubGlobal("process", Object.assign(Object.create(process), { argv: ["node", "seed.ts"] }));

  await import("../scripts/seed.ts");

  await vi.waitFor(async () => expect(await usernames()).toHaveLength(3), 10_000);
  expect(await usernames()).toEqual(["admin1", "admin2", "admin3"]);
}, 60_000);

test("test-seed works on the current schema, also a second time", async () => {
  await runTestSeed();
  await runTestSeed();

  const { rows } = await db.query<{ action: string; n: number }>(
    "SELECT action, count(*)::int AS n FROM automatic_changes GROUP BY action ORDER BY action",
  );
  // Per run and factory: 2 corrections of a weighment (2 entries each), 2 of an entry, one split
  // partner, and the voids of a weighment and an entry.
  expect(rows).toEqual([
    { action: "void", n: 4 * 3 },
    { action: "plate_correction", n: 4 * 6 },
    { action: "split", n: 4 * 1 },
  ]);
}, 60_000);

test("test-seed stops when one of its usernames belongs to another factory", async () => {
  const { id } = await createFactory(db, "Factory 1");
  await db.query("UPDATE users SET username = 'admin1' WHERE factory_id = $1", [id]);

  await expect(runTestSeed()).rejects.toThrow(/'admin1' belong to another factory.*--clean/);
  expect(await usernames()).toEqual(["admin1"]);
}, 60_000);
