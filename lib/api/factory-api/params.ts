import "server-only";
import { StatusCodes } from "http-status-codes";
import * as z from "zod";
import type { OperationalMode } from "@/lib/rbac";
import { ServiceError } from "../errors";
import { sanitizePostgrestSearch } from "../query/search";

const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 100;
/** The most ids one id filter takes, keeping the query PostgREST receives a sane length. */
const MAX_IDS = 100;

/** What the query string of a v1 list may filter on. */
export interface ListFilters {
  views: Record<OperationalMode, `${OperationalMode}_${"entries" | "weighments"}_view`>;
  /** Id columns, each filtered by a comma-separated list in the query param of the same name. */
  idFilters: readonly string[];
  types: readonly string[];
}

const isoDate = (name: string) =>
  z.union([z.iso.date(), z.iso.datetime({ offset: true })], {
    error: `${name} must be an ISO 8601 date or date-time, such as 2026-12-14 or 2026-12-14T05:30:00Z.`,
  });

const commaList = <T extends z.ZodType>(item: T, message: string, max: number) =>
  z.string().transform((value, ctx) => {
    const parsed = z
      .array(item)
      .min(1)
      .max(max)
      .safeParse(value.split(",").map((part) => part.trim()));
    if (parsed.success) return parsed.data;
    ctx.addIssue({ code: "custom", message });
    return z.NEVER;
  });

const wholeNumber = (message: string, max: number) =>
  z.coerce
    .number({ error: message })
    .pipe(z.int({ error: message }).min(1, { error: message }).max(max, { error: message }));

export function paramsSchema(list: ListFilters) {
  const shape: Record<string, z.ZodType> = {
    sort: z.enum(["asc", "desc"], { error: "sort must be asc or desc." }).default("desc"),
    from: isoDate("from").optional(),
    to: isoDate("to").optional(),
    page: wholeNumber("page must be a whole number from 1.", Number.MAX_SAFE_INTEGER).default(1),
    page_size: wholeNumber(
      `page_size must be a whole number from 1 to ${MAX_PAGE_SIZE}.`,
      MAX_PAGE_SIZE,
    ).default(DEFAULT_PAGE_SIZE),
    vehicle_number: z
      .string()
      .max(20, { error: "vehicle_number must be at most 20 characters." })
      // Check before escaping so wildcard-only values like "%%%" fail instead of matching literal "%".
      .refine((value) => /[a-z0-9]/i.test(value), {
        error: "vehicle_number must hold at least one letter or digit.",
      })
      .transform((value) => sanitizePostgrestSearch(value.trim()))
      .optional(),
    type: commaList(
      z.enum(list.types as [string, ...string[]]),
      `type must be a comma-separated list of: ${list.types.join(", ")}.`,
      // A repeated value is harmless, so only the values are checked, not how many.
      Number.MAX_SAFE_INTEGER,
    )
      .transform((values) => [...new Set(values)])
      .optional(),
  };
  for (const name of list.idFilters) {
    shape[name] = commaList(
      z
        .string()
        .regex(/^[1-9]\d{0,9}$/)
        .transform(Number)
        .pipe(z.int32()),
      `${name} must be a comma-separated list of up to ${MAX_IDS} ids.`,
      MAX_IDS,
    ).optional();
  }
  return z.strictObject(shape, {
    error: (issue) =>
      issue.code === "unrecognized_keys"
        ? `Unknown parameter: ${issue.keys.join(", ")}.`
        : undefined,
  });
}

export interface Params {
  sort: "asc" | "desc";
  from?: string;
  to?: string;
  page: number;
  page_size: number;
  vehicle_number?: string;
  type?: string[];
  [idFilter: string]: unknown;
}

/** A query string as one value per name: a repeated parameter is the caller's mistake. */
export function singleValuedParams(searchParams: URLSearchParams): Record<string, string> {
  const params: Record<string, string> = {};
  for (const [name, value] of searchParams) {
    if (Object.hasOwn(params, name)) {
      throw new ServiceError(
        `${name} was sent more than once: send it once, as a comma-separated list where it takes several values.`,
        StatusCodes.BAD_REQUEST,
      );
    }
    params[name] = value;
  }
  return params;
}
