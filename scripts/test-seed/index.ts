/**
 * Test data seeder: factories, users, centers, entries with photos, weighments and changes,
 * written to D1 in one SQL run.
 *
 *   pnpm seed:test --reset    reset the local database first (drops all local data)
 *   pnpm seed:test            seed the local database, which must be empty
 *
 * Local only: the test accounts have fixed, public passwords (admin1/admin123, ...), so --remote
 * is refused.
 *
 * Photos go to local R2 through the dev-only upload route, so run `pnpm dev` alongside.
 */

import { spawnSync } from "node:child_process";
import { insertSql, isEmpty, parseTarget, runSql } from "../sql.ts";
import { buildCenters } from "./centers.ts";
import { applyChanges } from "./changes.ts";
import { type EntryGroup, buildEntries } from "./entries.ts";
import { buildFactories } from "./factories.ts";
import { uploadPhotos } from "./photos.ts";
import type { ManualWeighmentRow, SeedContext, WeighmentRow } from "./types.ts";
import { buildUsers } from "./users.ts";
import { pairEntries } from "./weighments.ts";

async function main() {
  const argv = process.argv.slice(2);
  const target = parseTarget(argv);
  const reset = argv.includes("--reset");

  if (target.remote) {
    throw new Error("The test seed only writes to the local database: its passwords are public.");
  }

  console.log("=================================================");
  console.log("🚀 Janus Test Database Seeder");
  console.log(`🗄️  Database: ${target.remote ? "deployed D1 (--remote)" : "local D1"}`);
  console.log("=================================================");

  if (reset) {
    if (target.remote) throw new Error("--reset only works on the local database.");
    console.log("\n🧹 Resetting the local database...");
    const result = spawnSync("pnpm", ["exec", "void", "db", "reset", "--yes"], {
      stdio: "inherit",
    });
    if (result.status !== 0) throw new Error("void db reset failed");
  }

  // Ids are assigned here, so the target must not already hold rows they could collide with.
  if (!isEmpty(target)) {
    throw new Error(
      target.remote
        ? "The deployed database already has data; the test seed only writes to an empty one."
        : "The local database already has data. Re-run with --reset to start from an empty one.",
    );
  }

  console.log("\n🏭 Building factories, users and centers...");
  const {
    rows: factories,
    primaryFactoryId,
    secondaryFactoryId,
    rawApiKeys: factoryApiKeys,
  } = buildFactories();
  const users = await buildUsers({ primaryFactoryId, secondaryFactoryId });
  const centers = buildCenters({ primaryFactoryId, secondaryFactoryId });

  const ctx: SeedContext = {
    primaryFactoryId,
    secondaryFactoryId,
    userIds: users.ids,
    primaryCenterIds: centers.primaryCenterIds,
    secondaryCenterIds: centers.secondaryCenterIds,
  };

  console.log("⚖️ Building entries, weighments and changes...");
  const entries = buildEntries(ctx);
  const weighments: { automatic: WeighmentRow[]; manual: ManualWeighmentRow[] } = {
    automatic: pairEntries(entries.automatic),
    manual: pairEntries(entries.manual),
  };
  const changes = applyChanges({ ctx, entries, weighments });

  // The upload route only exists in local development.
  const uploaded = target.remote ? new Set<string>() : await uploadPhotos(entries.photoTargets);
  if (target.remote) console.warn("  ⚠️ Photos are not uploaded to the deployed R2 bucket.");

  // In id order, keeping only photos that were stored.
  const flat = <T extends { id: number; images: string[] }>(group: EntryGroup<T>) =>
    [...group.pairedInEntries, ...group.pairedOutEntries, ...group.standaloneEntries]
      .map((row) => ({ ...row, images: row.images.filter((key) => uploaded.has(key)) }))
      .sort((a, b) => a.id - b.id);

  const automaticEntries = flat(entries.automatic);
  const manualEntries = flat(entries.manual);

  console.log("\n💾 Writing to the database...");
  runSql(
    [
      ...insertSql("factories", factories),
      ...insertSql("user", users.user),
      ...insertSql("account", users.account),
      ...insertSql("centers", centers.rows),
      ...insertSql("automatic_entries", automaticEntries),
      ...insertSql("manual_entries", manualEntries),
      ...insertSql("automatic_weighments", weighments.automatic),
      ...insertSql("manual_weighments", weighments.manual),
      ...insertSql("automatic_changes", changes.automatic),
      ...insertSql("manual_changes", changes.manual),
    ],
    target,
  );

  console.log("\n=================================================");
  console.log("🎉 Test database seeded:");
  console.log(
    `  • ${factories.length} factories, ${users.user.length} users, ${centers.rows.length} centers`,
  );
  console.log(
    `  • ${automaticEntries.length} automatic and ${manualEntries.length} manual entries`,
  );
  console.log(
    `  • ${weighments.automatic.length} automatic and ${weighments.manual.length} manual weighments`,
  );
  console.log(
    `  • ${changes.automatic.length} automatic and ${changes.manual.length} manual changes`,
  );
  console.log(`  • ${uploaded.size} photos`);
  console.log(
    "  • Logins: admin1/admin123, manager1/manager123, operator1/operator123 (and Apex: admin2, manager2, operatorApex1)",
  );
  console.log("  • Factory API keys:");
  for (const factory of factories) {
    console.log(`    - ${factory.name} (ID: ${factory.id}) ➜ ${factoryApiKeys.get(factory.id!)}`);
  }
  console.log("  • Center API keys:");
  for (const center of centers.rows) {
    console.log(`    - ${center.name} (ID: ${center.id}) ➜ ${centers.rawApiKeys.get(center.id)}`);
  }
  console.log("=================================================");
}

main().catch((err) => {
  console.error("❌ Test seeding failed:", err);
  process.exit(1);
});
