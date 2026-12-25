import { R2_BUCKET } from "../r2.ts";
import { SUPABASE_URL } from "../supabase.ts";
import { clearDatabase } from "./clear.ts";
import { parseTestSeedArgs } from "./parse-args.ts";
import { seedFactories } from "./factories.ts";
import { seedUsers } from "./users.ts";
import { seedCenters } from "./centers.ts";
import { seedEntries } from "./entries.ts";
import { seedWeighments } from "./weighments.ts";
import { seedChanges } from "./changes.ts";
import type { SeedContext } from "./types.ts";

async function main() {
  const { clean } = parseTestSeedArgs(process.argv.slice(2), {
    supabaseUrl: SUPABASE_URL,
    r2Bucket: R2_BUCKET,
  });

  console.log("=================================================");
  console.log("🚀 Starting Mesto Modular Test Database Seeder");
  console.log(`📡 Supabase Endpoint: ${SUPABASE_URL}`);
  console.log("=================================================");

  if (clean) {
    await clearDatabase();
  }

  const { primaryFactoryId, secondaryFactoryId } = await seedFactories();

  const userMap = await seedUsers({ primaryFactoryId, secondaryFactoryId });

  const { primaryCenterIds, secondaryCenterIds } = await seedCenters({
    primaryFactoryId,
    secondaryFactoryId,
  });

  const ctx: SeedContext = {
    primaryFactoryId,
    secondaryFactoryId,
    userMap,
    primaryCenterIds,
    secondaryCenterIds,
  };

  const { automatic, manual } = await seedEntries(ctx);

  const weighments = await seedWeighments({ automatic, manual });

  await seedChanges({ ctx, entries: { automatic, manual }, weighments });

  console.log("\n=================================================");
  console.log("🎉 Test database seeding complete with zero errors!");
  console.log("=================================================");
}

main().catch((err) => {
  console.error("❌ Test seeding failed:", err);
  process.exit(1);
});
