import { expect, test } from "vitest";
import { parseTestSeedArgs } from "../scripts/test-seed/parse-args.ts";

const targets = {
  supabaseUrl: "https://abcd1234.supabase.co",
  r2Bucket: "mesto-photos",
};

test("seeding needs the target's hostname typed back", () => {
  expect(() => parseTestSeedArgs([], targets)).toThrow(
    /published passwords in abcd1234\.supabase\.co .*"mesto-photos"\. Re-run with --confirm=abcd1234\.supabase\.co if/,
  );
  expect(() => parseTestSeedArgs(["--confirm=other.supabase.co"], targets)).toThrow(
    "--confirm=abcd1234.supabase.co",
  );
  expect(parseTestSeedArgs(["--confirm=abcd1234.supabase.co"], targets)).toEqual({ clean: false });
});

test.each(["--clean", "--reset"])("%s also needs the bucket typed back", (flag) => {
  expect(() => parseTestSeedArgs([flag], targets)).toThrow(
    /deletes every row in abcd1234\.supabase\.co .* 1\/ and 2\/ .*"mesto-photos".* Re-run with --confirm=abcd1234\.supabase\.co --confirm-r2=mesto-photos if/,
  );
  // Only the flag that is missing is printed.
  expect(() => parseTestSeedArgs([flag, "--confirm=abcd1234.supabase.co"], targets)).toThrow(
    "Re-run with --confirm-r2=mesto-photos if",
  );
  expect(() =>
    parseTestSeedArgs(
      [flag, "--confirm=abcd1234.supabase.co", "--confirm-r2=other-bucket"],
      targets,
    ),
  ).toThrow("Re-run with --confirm-r2=mesto-photos if");
  expect(
    parseTestSeedArgs(
      [flag, "--confirm=abcd1234.supabase.co", "--confirm-r2=mesto-photos"],
      targets,
    ),
  ).toEqual({ clean: true });
});

test("unknown flags are rejected, even when everything else is confirmed", () => {
  expect(() => parseTestSeedArgs(["--confirm=abcd1234.supabase.co", "--dry-run"], targets)).toThrow(
    'Unknown argument "--dry-run"',
  );
});
