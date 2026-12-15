import "server-only";
import * as z from "zod";

/** PostgREST's "Requested range not satisfiable": the offset is past the last row. */
export const PAGE_PAST_END = "PGRST103";

export interface PaginationParams {
  page: number;
  pageSize: number;
  offset: number;
}

/** The JSON body of a paginated table read; keys are snake_case like the rest of the API. */
export interface PaginatedResult<T> {
  data: T[];
  total_count: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).catch(1),
  page_size: z.coerce.number().int().min(1).max(100).catch(15),
});

/**
 * Parses pagination parameters from URL search params. A page below 1 or a page_size outside
 * [1, 100] falls back to the default (page 1, 15 rows).
 */
export function parsePagination(searchParams: URLSearchParams): PaginationParams {
  const { page, page_size: pageSize } = paginationQuerySchema.parse({
    page: searchParams.get("page"),
    page_size: searchParams.get("page_size"),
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
    total_count: totalCount,
    page: pagination.page,
    page_size: pagination.pageSize,
    total_pages: totalPages,
  };
}
