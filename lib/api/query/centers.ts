import "server-only";
import type { PaginatedEntityQueryOptions } from "./entity-query";

export const CENTER_SORT_COLUMNS = ["id", "name", "created_at", "updated_at"] as const;

/** The centers table read, shared by its Route Handler and the server's table prefetch. */
export function centersQueryOptions(
  request: Request,
  factoryId: number,
): PaginatedEntityQueryOptions<(typeof CENTER_SORT_COLUMNS)[number]> {
  return {
    request,
    factoryId,
    table: "centers",
    select: "id, name, created_at, updated_at",
    allowedSortColumns: CENTER_SORT_COLUMNS,
    defaultSort: { col: "id", ascending: false },
    searchColumns: ["name"],
    integerColumns: ["id"],
  };
}
