import { expect, test } from "vitest";
import { cliOptionsSchema, parseCliArgs } from "../scripts/seed-cli.ts";

test("--center-names alone creates one center per name", () => {
  const args = parseCliArgs(["--center-names", "Main Weighbridge,North Scale"]);
  expect(args.center_names).toEqual(["Main Weighbridge", "North Scale"]);
});

test("--centers without names creates generated names, one center by default", () => {
  expect(parseCliArgs([]).center_names).toEqual(["Center 1"]);
  expect(parseCliArgs(["--centers", "2"]).center_names).toEqual(["Center 1", "Center 2"]);
});

test("--centers above the name count fills the rest with generated names", () => {
  const args = parseCliArgs(["--centers", "3", "--center-names", "Main Weighbridge"]);
  expect(args.center_names).toEqual(["Main Weighbridge", "Center 2", "Center 3"]);
});

test("more names than --centers is rejected instead of dropping names", () => {
  const result = cliOptionsSchema.safeParse({ centers: "1", center_names: "Alpha,Bravo" });
  expect(result.success).toBe(false);
});

test("a given name colliding with a generated one is rejected before any insert", () => {
  const result = cliOptionsSchema.safeParse({ centers: "3", center_names: "Gate,Center 3" });
  expect(result.success).toBe(false);
  expect(cliOptionsSchema.safeParse({ center_names: "Gate,Gate" }).success).toBe(false);
});

test("without --admin-password no fixed default is used", () => {
  expect(parseCliArgs([]).admin_password).toBeUndefined();
});

test.each([
  ["an unquoted second word", ["--factory", "Apex", "Agro"]],
  ["a word before any flag", ["Apex", "--centers", "2"]],
  ["a single-dash word", ["-factory"]],
])("%s is refused instead of dropped", (_, argv) => {
  expect(() => parseCliArgs(argv)).toThrow(/Unexpected word "(Agro|Apex|-factory)"/);
});

test.each([
  [["--centers"]],
  [["--receipt-images-per-row", "--centers", "2"]],
  [["--factory", "--centers", "2"]],
])("a flag without a value is refused: %j", (argv) => {
  expect(() => parseCliArgs(argv)).toThrow(/Missing value for/);
});

test("the factory name fits the database, also as the admin's name", () => {
  const accepts = (factory: string) => cliOptionsSchema.safeParse({ factory }).success;
  expect(accepts("AB")).toBe(false);
  expect(accepts("Apex Agro")).toBe(true);
  // "Admin <name>" must fit chk_users_name's 50 characters.
  expect(accepts("a".repeat(44))).toBe(true);
  expect(accepts("a".repeat(45))).toBe(false);
});

test("--admin-password follows the app's rule for a new password", () => {
  const accepts = (admin_password: string) =>
    cliOptionsSchema.safeParse({ admin_password }).success;
  expect(accepts("      ")).toBe(false);
  expect(accepts("  secret12  ")).toBe(true);
});
