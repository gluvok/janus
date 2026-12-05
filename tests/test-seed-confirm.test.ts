import { expect, test } from "vitest";
import { cleanTarget } from "../scripts/test-seed/confirm-clean.ts";

const url = "https://abcd1234.supabase.co";

test("seeding without --clean never clears anything", () => {
  expect(cleanTarget([], url)).toBe(false);
});

test("--clean deletes every table, so it needs the target's hostname typed back", () => {
  expect(() => cleanTarget(["--clean"], url)).toThrow("--confirm=abcd1234.supabase.co");
  expect(() => cleanTarget(["--reset", "--confirm=other.supabase.co"], url)).toThrow();
  expect(cleanTarget(["--clean", "--confirm=abcd1234.supabase.co"], url)).toBe(true);
});
