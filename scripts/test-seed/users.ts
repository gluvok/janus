/**
 * Provisions tenant users covering all 3 role_enum variants.
 */

import argon2 from "argon2";
import { supabase } from "../supabase.ts";
import { ensureRows } from "./ensure-rows.ts";

export async function seedUsers({
  primaryFactoryId,
  secondaryFactoryId,
}: {
  primaryFactoryId: number;
  secondaryFactoryId: number;
}): Promise<Map<string, number>> {
  console.log("\n👥 [2/6] Seeding Users with all role_enum variants...");

  const [adminHash, managerHash, operatorHash] = await Promise.all([
    argon2.hash("admin123"),
    argon2.hash("manager123"),
    argon2.hash("operator123"),
  ]);

  const userConfigs = [
    // Factory 1 Users (Alpha)
    {
      username: "admin1",
      name: "System Administrator",
      role: "admin",
      password_hash: adminHash,
      factory_id: primaryFactoryId,
    },
    {
      username: "manager1",
      name: "Operations Manager Alpha",
      role: "manager",
      password_hash: managerHash,
      factory_id: primaryFactoryId,
    },
    {
      username: "operator1",
      name: "Main Scale Operator Alpha",
      role: "operator",
      password_hash: operatorHash,
      factory_id: primaryFactoryId,
    },
    {
      username: "operator2",
      name: "Inbound Gate Operator Alpha",
      role: "operator",
      password_hash: operatorHash,
      factory_id: primaryFactoryId,
    },
    // Factory 2 Users (Apex)
    {
      username: "admin2",
      name: "Admin Apex Logistics",
      role: "admin",
      password_hash: adminHash,
      factory_id: secondaryFactoryId,
    },
    {
      username: "manager2",
      name: "Apex Logistics Manager",
      role: "manager",
      password_hash: managerHash,
      factory_id: secondaryFactoryId,
    },
    {
      username: "operator3",
      name: "Apex Gate Operator",
      role: "operator",
      password_hash: operatorHash,
      factory_id: secondaryFactoryId,
    },
  ];

  // Usernames are unique across factories, so ensureRows would take another factory's user as ours.
  const { data: existing, error } = await supabase
    .from("users")
    .select("username, factory_id")
    .in(
      "username",
      userConfigs.map((u) => u.username),
    );
  if (error) throw error;
  const factoryOf = new Map(userConfigs.map((u) => [u.username, u.factory_id]));
  const taken = existing.filter((row) => row.factory_id !== factoryOf.get(row.username));
  if (taken.length > 0) {
    throw new Error(
      `Test usernames ${taken.map((row) => `'${row.username}'`).join(", ")} belong to another factory. Run with --clean, which deletes every record, or use another project.`,
    );
  }

  const { ids: userMap } = await ensureRows("users", userConfigs, {
    column: "username",
    keyOf: (u) => u.username,
  });

  console.log(`  ✓ Users ready: ${userMap.size} users across 3 roles.`);
  return userMap;
}
