/**
 * Test users covering all three roles in both factories.
 */

import { type StaffUser, sqlRows, staffRows } from "../users.ts";

export async function buildUsers({
  primaryFactoryId,
  secondaryFactoryId,
}: {
  primaryFactoryId: number;
  secondaryFactoryId: number;
}) {
  const admin = { role: "admin", password: "admin123" } as const;
  const manager = { role: "manager", password: "manager123" } as const;
  const operator = { role: "operator", password: "operator123" } as const;

  const users: StaffUser[] = [
    // Factory 1 (Alpha)
    { ...admin, username: "admin1", name: "System Administrator", factoryId: primaryFactoryId },
    {
      ...manager,
      username: "manager1",
      name: "Operations Manager Alpha",
      factoryId: primaryFactoryId,
    },
    {
      ...operator,
      username: "operator1",
      name: "Main Scale Operator Alpha",
      factoryId: primaryFactoryId,
    },
    {
      ...operator,
      username: "operator2",
      name: "Inbound Gate Operator Alpha",
      factoryId: primaryFactoryId,
    },
    // Factory 2 (Apex)
    { ...admin, username: "admin2", name: "Admin Apex Logistics", factoryId: secondaryFactoryId },
    {
      ...manager,
      username: "manager2",
      name: "Apex Logistics Manager",
      factoryId: secondaryFactoryId,
    },
    {
      ...operator,
      username: "operatorApex1",
      name: "Apex Gate Operator",
      factoryId: secondaryFactoryId,
    },
  ];

  return sqlRows(await staffRows(users));
}
