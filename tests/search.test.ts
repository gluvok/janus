import { expect, test, vi } from "vitest";
import type { TableQuery } from "../lib/api/query/filters.ts";
import { resolveRelationIds } from "../lib/api/query/relation-search.ts";
import { applySearch } from "../lib/api/query/search.ts";
import { supabase } from "../lib/supabase.ts";

vi.mock("@/lib/supabase", () => ({ supabase: { from: vi.fn() } }));

/** Records the one filter call applySearch makes. */
function recordingQuery() {
  const calls: [string, ...unknown[]][] = [];
  const query = {
    or: (filter: string) => (calls.push(["or", filter]), query),
  };
  return { query: query as unknown as TableQuery, calls };
}

test("names are matched through the ids they resolve to, not the joined name columns", () => {
  const { query, calls } = recordingQuery();

  applySearch(query, "acme", {
    searchColumns: ["vehicle_number"],
    relationIds: { center_id: [3, 5], creator_id: [8] },
  });

  expect(calls).toEqual([
    ["or", "vehicle_number.ilike.%acme%,center_id.in.(3,5),creator_id.in.(8)"],
  ]);
});

test("a relation with no matching ids adds no condition", () => {
  const { query, calls } = recordingQuery();

  applySearch(query, "ka01", {
    searchColumns: ["vehicle_number"],
    relationIds: { center_id: [] },
  });

  expect(calls).toEqual([["or", "vehicle_number.ilike.%ka01%"]]);
});

test("numbers and enum values are still matched alongside the relations", () => {
  const { query, calls } = recordingQuery();

  applySearch(query, "12", {
    searchColumns: ["vehicle_number"],
    integerColumns: ["id"],
    numericColumns: ["net"],
    relationIds: { center_id: [12] },
  });

  expect(calls).toEqual([["or", "vehicle_number.ilike.%12%,center_id.in.(12),id.eq.12,net.eq.12"]]);
});

test("an unread plate is found with spaces typed for its underscores", () => {
  const { query, calls } = recordingQuery();
  const columns = { searchColumns: ["vehicle_number"], plateColumns: ["vehicle_number"] };

  applySearch(query, "No plate", columns);
  applySearch(query, "ka01", columns);

  expect(calls).toEqual([
    ["or", "vehicle_number.ilike.%No plate%,vehicle_number.eq.NO_PLATE_DETECTED"],
    ["or", "vehicle_number.ilike.%ka01%"],
  ]);
});

/** A stand-in for one supabase-js select chain: its name filter is the last call. */
function selectChain(rows: { id: number }[]) {
  const result = async () => ({ data: rows, error: null });
  const chain = {
    select: () => chain,
    eq: vi.fn(() => chain),
    ilike: vi.fn(() => chain),
    or: vi.fn(() => chain),
    limit: vi.fn(result),
  };
  return chain;
}

test("center and user names are looked up within the factory only", async () => {
  const centers = selectChain([{ id: 3 }, { id: 5 }]);
  const users = selectChain([{ id: 8 }]);
  vi.mocked(supabase.from).mockImplementation(
    (table: string) => (table === "centers" ? centers : users) as never,
  );

  const ids = await resolveRelationIds(1, "acme", [
    { idColumn: "in_center_id", source: "centers" },
    { idColumn: "out_center_id", source: "centers" },
    { idColumn: "creator_id", source: "users" },
  ]);

  expect(ids).toEqual({ in_center_id: [3, 5], out_center_id: [3, 5], creator_id: [8] });
  expect(centers.eq).toHaveBeenCalledWith("factory_id", 1);
  expect(centers.ilike).toHaveBeenCalledWith("name", "%acme%");
  expect(users.eq).toHaveBeenCalledWith("factory_id", 1);
  expect(users.or).toHaveBeenCalledWith("name.ilike.%acme%,username.ilike.%acme%");
  // Each source is queried once, however many columns read it.
  expect(supabase.from).toHaveBeenCalledTimes(2);
});

test("with no search, nothing is looked up", async () => {
  expect(await resolveRelationIds(1, "  ", [{ idColumn: "center_id", source: "centers" }])).toEqual(
    {},
  );
  expect(supabase.from).not.toHaveBeenCalled();
});

test("purely numeric searches skip relation name lookups", async () => {
  expect(
    await resolveRelationIds(1, "12345.5", [{ idColumn: "center_id", source: "centers" }]),
  ).toEqual({});
  expect(supabase.from).not.toHaveBeenCalled();
});
