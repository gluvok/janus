import { expect, test, vi } from "vitest";
import type { TableQuery } from "../lib/api/query/filters.ts";
import { resolveRelationIds } from "../lib/api/query/relation-search.ts";
import { executeChangesQuery } from "../lib/api/query/changes.ts";
import { applySearch } from "../lib/api/query/search.ts";
import { executeWeighmentsQuery } from "../lib/api/query/weighments.ts";
import { NO_PLATE_DETECTED } from "../lib/schemas/entries/index.ts";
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
    ["or", 'vehicle_number.ilike."%acme%",center_id.in.(3,5),creator_id.in.(8)'],
  ]);
});

test("a relation with no matching ids adds no condition", () => {
  const { query, calls } = recordingQuery();

  applySearch(query, "ka01", {
    searchColumns: ["vehicle_number"],
    relationIds: { center_id: [] },
  });

  expect(calls).toEqual([["or", 'vehicle_number.ilike."%ka01%"']]);
});

test("numbers and enum values are still matched alongside the relations", () => {
  const { query, calls } = recordingQuery();

  applySearch(query, "12", {
    searchColumns: ["vehicle_number"],
    integerColumns: ["id"],
    numericColumns: ["net"],
    relationIds: { center_id: [12] },
  });

  expect(calls).toEqual([
    ["or", 'vehicle_number.ilike."%12%",center_id.in.(12),id.eq.12,net.eq.12'],
  ]);
});

test("an unread plate is found with spaces typed for its underscores", () => {
  const { query, calls } = recordingQuery();
  const columns = { searchColumns: ["vehicle_number"], plateColumns: ["vehicle_number"] };

  applySearch(query, "No plate", columns);
  applySearch(query, "ka01", columns);

  expect(calls).toEqual([
    [
      "or",
      'vehicle_number.ilike."%No plate%",vehicle_number.ilike."%NOPLATE%",vehicle_number.eq.NO_PLATE_DETECTED',
    ],
    ["or", 'vehicle_number.ilike."%ka01%"'],
  ]);
});

test("applySearch matches NO_PLATE_DETECTED across repeated spaces", () => {
  const or = vi.fn().mockReturnThis();
  applySearch({ or } as unknown as TableQuery, "no  plate", {
    searchColumns: ["vehicle_number"],
    plateColumns: ["vehicle_number"],
  });
  expect(or).toHaveBeenCalledWith(
    expect.stringContaining(`vehicle_number.eq.${NO_PLATE_DETECTED}`),
  );
});

/** The conditions a search for `text` makes over a weighment's columns. */
function conditionsFor(text: string): string {
  const { query, calls } = recordingQuery();
  applySearch(query, text, {
    searchColumns: ["vehicle_number"],
    plateColumns: ["vehicle_number"],
    integerColumns: ["id"],
    numericColumns: ["net"],
  });
  return calls[0][1] as string;
}

test("a plate typed with spaces or dashes finds the plate, which is stored without them", () => {
  expect(conditionsFor("OD 02 AB 1234")).toBe(
    'vehicle_number.ilike."%OD 02 AB 1234%",vehicle_number.ilike."%OD02AB1234%"',
  );
  expect(conditionsFor("od-02-ab")).toBe(
    'vehicle_number.ilike."%od-02-ab%",vehicle_number.ilike."%OD02AB%"',
  );
  // Nothing is left of these but the separators, which would match every plate.
  expect(conditionsFor("-")).toBe('vehicle_number.ilike."%-%"');
});

test.each([
  ["weighments", executeWeighmentsQuery, ["vehicle_number"]],
  ["changes", executeChangesQuery, ["old_vehicle_number", "new_vehicle_number", "vehicle_number"]],
])("the %s search does so on every plate column", async (_table, execute, columns) => {
  const or = vi.fn();
  const query: object = new Proxy(Promise.resolve({ data: [], count: 0, error: null }), {
    get: (target, method) => {
      if (method === "then") return target.then.bind(target);
      return method === "or" ? or.mockImplementation(() => query) : () => query;
    },
  });
  vi.mocked(supabase.from).mockReturnValue(query as never);

  await execute(new Request("http://mesto.example/?search=OD-02"), 7, "automatic");

  for (const column of columns) {
    expect(or.mock.lastCall?.[0].split(",")).toContain(`${column}.ilike."%OD02%"`);
  }
});

test("record numbers and weights are found as the app shows them", () => {
  // A weight is never written with a "#".
  expect(conditionsFor("#37")).toBe('vehicle_number.ilike."%#37%",id.eq.37');
  expect(conditionsFor("12,500")).toBe('vehicle_number.ilike."%12,500%",id.eq.12500,net.eq.12500');
  expect(conditionsFor("1,25,000.5")).toBe('vehicle_number.ilike."%1,25,000.5%",net.eq.125000.5');
  for (const text of ["#", "#a1", "1,2", ",500"]) {
    expect(conditionsFor(text)).not.toContain(".eq.");
  }
});

test("punctuation in the search is matched, and can't end the filter value early", () => {
  expect(conditionsFor("Gate (North)")).toContain('vehicle_number.ilike."%Gate (North)%"');
  expect(conditionsFor("wrong, plate")).toContain('vehicle_number.ilike."%wrong, plate%"');
  expect(conditionsFor("()")).toBe('vehicle_number.ilike."%()%"');
  expect(conditionsFor('a",id.gt.0')).toContain(String.raw`vehicle_number.ilike."%a\",id.gt.0%"`);
  // Escaped once for LIKE, then again for the quoted value.
  expect(conditionsFor("5%")).toContain(String.raw`vehicle_number.ilike."%5\\%%"`);
  expect(conditionsFor("a\\b")).toContain(String.raw`vehicle_number.ilike."%a\\\\b%"`);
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
  expect(users.or).toHaveBeenCalledWith('name.ilike."%acme%",username.ilike."%acme%"');
  // Each source is queried once, however many columns read it.
  expect(supabase.from).toHaveBeenCalledTimes(2);
});

test("a name with brackets is looked up as typed", async () => {
  const centers = selectChain([{ id: 3 }]);
  vi.mocked(supabase.from).mockReturnValue(centers as never);
  await resolveRelationIds(1, "Gate (North)", [{ idColumn: "center_id", source: "centers" }]);
  expect(centers.ilike).toHaveBeenCalledWith("name", "%Gate (North)%");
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
