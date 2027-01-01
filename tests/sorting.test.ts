import { expect, test } from "vitest";
import { applySortingAndPagination, type SortRule } from "../lib/api/query/sorting.ts";

type Order = [string, { ascending: boolean; nullsFirst?: boolean }];

function orderOf(rules: SortRule[]): Order[] {
  const orders: Order[] = [];
  const query = {
    order: (col: string, opts: Order[1]) => (orders.push([col, opts]), query),
    range: () => query,
  };
  applySortingAndPagination(query, rules, { page: 1, pageSize: 15, offset: 0 });
  return orders;
}

// The indexes use Postgres's default null order, and one that asks for another can't be used.
test("a column that is never empty is sorted in the order its index has", () => {
  expect(orderOf([{ col: "created_at", ascending: false }])).toEqual([
    ["created_at", { ascending: false }],
    ["id", { ascending: false }],
  ]);
});

test.each(["weighment_id", "new_weighment_id", "old_vehicle_number", "new_vehicle_number"])(
  "rows without a %s come last in both directions",
  (col) => {
    for (const ascending of [true, false]) {
      expect(orderOf([{ col, ascending }])[0]).toEqual([col, { ascending, nullsFirst: false }]);
    }
  },
);
