import { expect, test } from "vitest";
import { parseResetArgs } from "../scripts/reset-args.ts";

const targets = {
  supabaseUrl: "https://abcd1234.supabase.co",
  r2Bucket: "mesto-photos",
};

test("--dry-run succeeds without confirmation flags", () => {
  expect(parseResetArgs(["--dry-run"], targets)).toEqual({ dryRun: true });
});

test("resetting requires both --confirm and --confirm-r2", () => {
  expect(() => parseResetArgs([], targets)).toThrow(
    "--confirm=abcd1234.supabase.co --confirm-r2=mesto-photos",
  );
  expect(() =>
    parseResetArgs(["--confirm=other.supabase.co", "--confirm-r2=mesto-photos"], targets),
  ).toThrow("--confirm=abcd1234.supabase.co");
  expect(() =>
    parseResetArgs(["--confirm=abcd1234.supabase.co", "--confirm-r2=other-bucket"], targets),
  ).toThrow("--confirm-r2=mesto-photos");
  expect(
    parseResetArgs(["--confirm=abcd1234.supabase.co", "--confirm-r2=mesto-photos"], targets),
  ).toEqual({ dryRun: false });
});

test("--dry-run combined with matching flags stays in dry-run mode", () => {
  expect(
    parseResetArgs(
      ["--dry-run", "--confirm=abcd1234.supabase.co", "--confirm-r2=mesto-photos"],
      targets,
    ),
  ).toEqual({ dryRun: true });
});

test("unknown flags are rejected", () => {
  expect(() => parseResetArgs(["--dr-run"], targets)).toThrow('Unknown argument "--dr-run"');
  expect(() =>
    parseResetArgs(
      ["--confirm=abcd1234.supabase.co", "--confirm-r2=mesto-photos", "--dr-run"],
      targets,
    ),
  ).toThrow('Unknown argument "--dr-run"');
});
