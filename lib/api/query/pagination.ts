import "server-only";
import * as z from "zod";
import { internalError } from "../errors";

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

export function toPagination(page: number, pageSize: number): PaginationParams {
  return { page, pageSize, offset: (page - 1) * pageSize };
}

/** A bad page or page_size falls back to the default rather than failing the table read. */
export function parsePagination(searchParams: URLSearchParams): PaginationParams {
  const { page, page_size } = paginationQuerySchema.parse({
    page: searchParams.get("page"),
    page_size: searchParams.get("page_size"),
  });
  return toPagination(page, page_size);
}

/** The inclusive row range PostgREST's `.range()` takes for a page. */
export function pageRange({ offset, pageSize }: PaginationParams): [from: number, to: number] {
  return [offset, offset + pageSize - 1];
}

export function formatPaginatedResponse<T>(
  data: T[],
  totalCount: number,
  pagination: PaginationParams,
): PaginatedResult<T> {
  return {
    data,
    total_count: totalCount,
    page: pagination.page,
    page_size: pagination.pageSize,
    total_pages: Math.max(1, Math.ceil(totalCount / pagination.pageSize)),
  };
}

/**
 * The answer when the page is past the last row (PAGE_PAST_END): rows were removed, or the page
 * came from saved table state. An empty page with the real total lets the client move back.
 */
export async function emptyPageWithTotal<T>(
  countQuery: PromiseLike<{ count: number | null; error: unknown }>,
  pagination: PaginationParams,
  context: string,
): Promise<PaginatedResult<T>> {
  const { count, error } = await countQuery;
  if (error) internalError(context, error);
  return formatPaginatedResponse<T>([], count ?? 0, pagination);
}
