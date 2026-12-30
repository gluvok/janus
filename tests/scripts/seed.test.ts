import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// seed.ts and test-seed/index.ts run main() when imported, so each case sets argv, mocks the
// sql module (no database or `void` CLI is ever reached) and imports a fresh copy.
const sql = vi.hoisted(() => ({
  queryJson: vi.fn(),
  runSql: vi.fn(),
  isEmpty: vi.fn(() => true),
}));

vi.mock("../../scripts/sql.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../scripts/sql.ts")>()),
  ...sql,
}));

const originalArgv = process.argv;
let exit: ReturnType<typeof vi.spyOn>;
let logged: string[];

beforeEach(() => {
  vi.resetModules();
  sql.queryJson.mockReset();
  sql.runSql.mockReset();
  sql.isEmpty.mockClear();
  exit = vi.spyOn(process, "exit").mockImplementation((() => undefined) as never);
  logged = [];
  const record = (...args: unknown[]) => void logged.push(args.map(String).join(" "));
  vi.spyOn(console, "log").mockImplementation(record);
  vi.spyOn(console, "error").mockImplementation(record);
});

afterEach(() => {
  process.argv = originalArgv;
  vi.restoreAllMocks();
});

const run = async (script: string, ...args: string[]) => {
  process.argv = ["node", script, ...args];
  await import(script);
};

// main() is not awaited by the import: wait for the summary it prints once the write is done.
const finished = () =>
  vi.waitFor(() => expect(logged.join("\n")).toContain("Completed Successfully"), {
    timeout: 10_000,
  });

describe("scripts/seed.ts", () => {
  const SEED = "../../scripts/seed.ts";
  const PASSWORD = "Str0ng-and-unique";

  // The reads and the final lookup the seed makes, for a database with no rows yet.
  const emptyDatabase = () =>
    sql.queryJson
      .mockReturnValueOnce([[], []])
      .mockReturnValueOnce([[{ id: 1, name: "Factory 1", api_key_hash: "h" }], []]);

  it("refuses --remote without --admin-password, before any database call", async () => {
    await run(SEED, "--remote");

    expect(exit).toHaveBeenCalledWith(1);
    expect(logged.join("\n")).toContain("--admin-password");
    expect(sql.queryJson).not.toHaveBeenCalled();
    expect(sql.runSql).not.toHaveBeenCalled();
  });

  it("refuses --remote when the password flag has no value", async () => {
    await run(SEED, "--remote", "--admin-password");

    expect(exit).toHaveBeenCalledWith(1);
    expect(sql.queryJson).not.toHaveBeenCalled();
    expect(sql.runSql).not.toHaveBeenCalled();
  });

  it("writes to the deployed database with an explicit password, and prints that one", async () => {
    emptyDatabase();
    await run(SEED, "--remote", "--admin-password", PASSWORD);
    await finished();

    expect(exit).not.toHaveBeenCalled();
    expect(sql.runSql).toHaveBeenCalledOnce();
    expect(sql.runSql.mock.calls[0][1]).toEqual({ remote: true });
    expect(logged.join("\n")).toContain(`admin1 / ${PASSWORD}`);
  });

  it("keeps the admin123 default on the local database", async () => {
    emptyDatabase();
    await run(SEED);
    await finished();

    expect(exit).not.toHaveBeenCalled();
    expect(sql.runSql).toHaveBeenCalledOnce();
    expect(sql.runSql.mock.calls[0][1]).toEqual({ remote: false });
    expect(logged.join("\n")).toContain("admin1 / admin123");
  });

  it.each([
    ["A,Beta", "Center names must be at least 3 characters"],
    [`${"x".repeat(51)}`, "Center names must be at most 50 characters"],
    ["Main,Main", "Center names must be unique"],
  ])("refuses --center-names %s before any database call", async (names, error) => {
    await run(SEED, "--center-names", names);

    expect(exit).toHaveBeenCalledWith(1);
    expect(logged.join("\n")).toContain(error);
    expect(sql.queryJson).not.toHaveBeenCalled();
    expect(sql.runSql).not.toHaveBeenCalled();
  });
});

describe("scripts/test-seed/index.ts", () => {
  it("refuses --remote: its accounts have fixed passwords, so it never writes to a deployed database", async () => {
    await run("../../scripts/test-seed/index.ts", "--remote");
    await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(1));

    expect(sql.isEmpty).not.toHaveBeenCalled();
    expect(sql.runSql).not.toHaveBeenCalled();
  });
});
