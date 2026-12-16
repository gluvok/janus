import { expect, test } from "vitest";

import { runList } from "@/server/list/engine";
import { usersSource } from "@/server/list/sources/users";
import { userSchema } from "@/schemas/users";

import { STAFF, seedStaff } from "../server/seed-db";
import { openListDb, seedEntries } from "./drizzle-d1";

const SEED_ISO = new Date(Date.UTC(2030, 0, 1)).toISOString();
const staffIds = (factory: "one" | "two"): string[] =>
  Object.values(STAFF)
    .filter((s) => s.factory === factory)
    .map((s) => s.id);

async function list(query = "", factory: "one" | "two" = "one") {
  const { db, sqlite } = openListDb();
  // seedEntries adds the text-id users and their changelogs (admin-1, manager-1 are linked).
  const tenants = seedEntries(sqlite);
  seedStaff(sqlite, tenants);
  const result = await runList(
    db,
    usersSource,
    new URLSearchParams(query),
    tenants.factories[factory],
    {
      all: query.includes("all=true"),
    },
  );
  return { ...result, tenants };
}

test("UUID staff rows match the user schema, with ISO dates from ms and is_linked", async () => {
  const { data, tenants } = await list("all=true");
  const staff = data.filter((row) => staffIds("one").includes(row.id));
  expect(staff).toHaveLength(5);
  for (const { is_linked: _, ...row } of staff) {
    expect(() => userSchema.parse(row)).not.toThrow();
    expect(row).toMatchObject({ created_at: SEED_ISO, updated_at: SEED_ISO });
  }
  expect(data.find((row) => row.id === STAFF.linked.id)).toMatchObject({
    username: "staff.linked",
    name: "Staff linked",
    role: "operator",
    factory_id: tenants.factories.one,
    is_linked: true,
  });
  expect(data.find((row) => row.id === STAFF.operator.id)?.is_linked).toBe(false);
  // Changelog actors are linked too (automatic_changelogs.actor_id).
  expect(data.find((row) => row.id === "manager-1")?.is_linked).toBe(true);
  expect(data.find((row) => row.id === "operator-1")?.is_linked).toBe(false);
  expect(Object.keys(data[0]).sort()).toEqual(
    [
      "created_at",
      "factory_id",
      "id",
      "is_linked",
      "name",
      "role",
      "updated_at",
      "username",
    ].sort(),
  );
});

test("the list never returns another factory's user, whatever the search or facet", async () => {
  for (const query of ["", "search=staff", "search=foreign", "role=admin", "role=operator"]) {
    const { data, tenants } = await list(query);
    expect(data.every((row) => row.factory_id === tenants.factories.one)).toBe(true);
    expect(data.map((row) => row.id)).not.toContain(STAFF.foreignOperator.id);
  }
  const two = await list("", "two");
  expect(two.data.map((row) => row.id).sort()).toEqual(["admin-2", ...staffIds("two")].sort());
  expect(two.total_count).toBe(3);
});

test("default sort is id desc; search covers name, username and role; role is a facet", async () => {
  const { data, total_count } = await list();
  // Factory one: 3 text-id users + 5 staff.
  expect(total_count).toBe(8);
  const ids = data.map((row) => row.id);
  expect(ids).toEqual([...ids].sort().reverse());

  expect((await list("search=STAFF.MAN")).data.map((row) => row.id)).toEqual([STAFF.manager.id]);
  expect((await list("search=Staff otheradmin")).data.map((row) => row.id)).toEqual([
    STAFF.otherAdmin.id,
  ]);
  const byRoleSearch = await list("search=manag");
  expect(byRoleSearch.data.map((row) => row.role)).toEqual(["manager", "manager"]);

  const admins = await list("role=admin");
  expect(admins.data.map((row) => row.id).sort()).toEqual(
    ["admin-1", STAFF.admin.id, STAFF.otherAdmin.id].sort(),
  );
  const sortedByName = await list("sort=name.asc&role=operator");
  expect(sortedByName.data.map((row) => row.name)).toEqual([
    "Staff linked",
    "Staff operator",
    "User operator-1",
  ]);
});

test("the date range compares ms dates as ISO", async () => {
  expect((await list("from=2030-01-01&to=2030-01-01")).total_count).toBe(8);
  expect((await list("from=2030-01-02")).total_count).toBe(0);
  expect((await list("to=2029-12-31")).total_count).toBe(0);
});
