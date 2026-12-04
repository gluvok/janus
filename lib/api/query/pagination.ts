import "server-only";
import * as z from "zod";

export interface PaginationParams {
  page: number;
  pageSize: number;
  offset: number;
}

export interface PaginatedResult<T> {
  data: T[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).catch(1),
  pageSize: z.coerce.number().int().min(1).max(100).catch(15),
});

/**
 * Parses pagination parameters from URL search params. A page below 1 or a pageSize outside
 * [1, 100] falls back to the default (page 1, 15 rows).
 */
export function parsePagination(searchParams: URLSearchParams): PaginationParams {
  const { page, pageSize } = paginationQuerySchema.parse({
    page: searchParams.get("page"),
    pageSize: searchParams.get("pageSize"),
  });

  return { page, pageSize, offset: (page - 1) * pageSize };
}

/**
 * The body of a paginated table read: the rows plus paging totals.
 */
export function formatPaginatedResponse<T>(
  data: T[],
  totalCount: number,
  pagination: PaginationParams,
): PaginatedResult<T> {
  const totalPages = Math.max(1, Math.ceil(totalCount / pagination.pageSize));

  return {
    data,
    totalCount,
    page: pagination.page,
    pageSize: pagination.pageSize,
    totalPages,
  };
}
