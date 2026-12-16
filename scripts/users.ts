/** Better Auth user and credential-account rows, so seeded staff can sign in by username. */

import type { StaffRows } from "../src/server/users/staff-account.ts";
import type { Row } from "./sql.ts";

export { type StaffUser, checkPassword, staffRows } from "../src/server/users/staff-account.ts";

/** The rows for `insertSql`, which types Better Auth dates as `Date` and writes them as ms. */
export function sqlRows(staff: StaffRows<Row<"user">["factoryId"]>) {
  const dates = (r: { createdAt: number; updatedAt: number }) => ({
    createdAt: new Date(r.createdAt),
    updatedAt: new Date(r.updatedAt),
  });
  return {
    user: staff.user.map((u): Row<"user"> => ({ ...u, ...dates(u) })),
    account: staff.account.map((a): Row<"account"> => ({ ...a, ...dates(a) })),
    ids: staff.ids,
  };
}
