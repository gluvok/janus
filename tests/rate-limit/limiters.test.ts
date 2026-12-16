import { expect, it } from "vitest";

import { LIMITERS } from "@/server/rate-limit/limiters";

const MIN = 60_000;

// Copied by hand from the migration's lib/rate-limit/limiters.ts:8-95: [points, window in ms].
const MIGRATION: Record<string, [number, number]> = {
  login_fail: [5, 15 * MIN],
  login_ip: [30, 15 * MIN],
  logout_ip: [30, 15 * MIN],
  device: [20, MIN],
  device_key_fail: [10, 15 * MIN],
  factory_api: [60, MIN],
  factory_key_fail: [10, 15 * MIN],
  admin_panel: [5, MIN],
  admin_password_fail: [5, 15 * MIN],
  manual_entry_create: [5, MIN],
  manual_weighment_create: [5, MIN],
  void: [5, MIN],
  plate_correction: [5, MIN],
  center_update: [5, MIN],
  factory_update: [5, 10 * MIN],
  user_write: [10, MIN],
  account_update: [5, 15 * MIN],
  account_password_fail: [5, 15 * MIN],
  support: [5, 60 * MIN],
  read_entries_automatic: [30, MIN],
  read_entries_manual: [30, MIN],
  read_weighments_automatic: [30, MIN],
  read_weighments_manual: [30, MIN],
  read_changes_automatic: [30, MIN],
  read_changes_manual: [30, MIN],
  read_centers: [30, MIN],
  read_users: [30, MIN],
  read_dashboard: [10, MIN],
  read_account: [30, MIN],
  read_factory: [10, MIN],
  health: [6, MIN],
  anonymous: [30, MIN],
};

it("holds exactly the migration's limiters, with the same points and windows", () => {
  const expected = Object.fromEntries(
    Object.entries(MIGRATION).map(([name, [points, windowMs]]) => [name, { points, windowMs }]),
  );

  expect(LIMITERS).toEqual(expected);
  expect(Object.keys(LIMITERS)).toHaveLength(32);
});
