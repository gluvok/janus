import "server-only";
import { USER_ROLES, userRoleEnum } from "@/lib/schemas/users";
import { ALLOWED_SORT_COLUMNS, USER_ROW_SELECT_PROJECTION } from "@/app/api/users/_lib/projections";
import type { PaginatedEntityQueryOptions } from "./entity-query";
import { applyCommaSeparatedEnumFilter } from "./filters";

/** The users table read, shared by its Route Handler and the server's table prefetch. */
export function usersQueryOptions(
  request: Request,
  factoryId: number,
): PaginatedEntityQueryOptions<(typeof ALLOWED_SORT_COLUMNS)[number]> {
  return {
    request,
    factoryId,
    table: "users_view",
    select: USER_ROW_SELECT_PROJECTION,
    allowedSortColumns: ALLOWED_SORT_COLUMNS,
    defaultSort: { col: "id", ascending: false },
    searchColumns: ["name", "username"],
    integerColumns: ["id"],
    enumColumns: [{ column: "role", values: USER_ROLES }],
    applyCustomFilters: (query, params) =>
      applyCommaSeparatedEnumFilter(query, params.get("role"), "role", userRoleEnum),
  };
}
