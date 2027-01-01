import "server-only";
import * as z from "zod";
import { ENTRY_TYPES } from "@/lib/schemas/entries";
import { WEIGHMENT_TYPES } from "@/lib/schemas/weighments";
import { normalizeVehicleNumber } from "@/lib/validation/helpers";
import { endOfDay, isDateOnly } from "../query/date-range";
import { escapeLike } from "../query/search";

const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 100;
/** The most ids one id filter takes, keeping the query PostgREST receives a sane length. */
const MAX_IDS = 100;

/** The parameters that take ids, each filtering the column of the same name. */
export const ID_FILTERS = ["id", "center_id", "in_center_id", "out_center_id"] as const;

/** What the query string of a v1 list holds once it is checked; each list takes some of the filters. */
export interface Params extends Partial<Record<(typeof ID_FILTERS)[number], number[]>> {
  sort: "asc" | "desc";
  from?: string;
  to?: string;
  updated_from?: string;
  page: number;
  page_size: number;
  vehicle_number?: string;
  type?: string[];
}

// The time is passed on as sent, to its last microsecond, so what Postgres refuses is refused here.
const isoDate = (name: string) =>
  z
    .union([z.iso.date(), z.iso.datetime({ offset: true })], {
      error: `${name} must be an ISO 8601 date or date-time, such as 2026-12-14 or 2026-12-14T05:30:00Z.`,
    })
    .refine((value) => value >= "1970", { error: `${name} must be in 1970 or later.` })
    .refine((value) => !/[+-](1[6-9]|2\d):\d\d$/.test(value), {
      error: `${name} must have a UTC offset under 16 hours.`,
    })
    .optional();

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

const idList = (name: (typeof ID_FILTERS)[number]) =>
  commaList(
    z
      .string()
      .regex(/^[1-9]\d{0,9}$/)
      .transform(Number)
      .pipe(z.int32()),
    `${name} must be a comma-separated list of up to ${MAX_IDS} ids.`,
    MAX_IDS,
  ).optional();

const typeList = (types: readonly [string, ...string[]]) =>
  commaList(
    z.enum(types),
    `type must be a comma-separated list of: ${types.join(", ")}.`,
    // A repeated value is harmless, so only the values are checked, not how many.
    Number.MAX_SAFE_INTEGER,
  )
    .transform((values) => [...new Set(values)])
    .optional();

const wholeNumber = (message: string, max: number) =>
  z.coerce
    .number({ error: message })
    .pipe(z.int({ error: message }).min(1, { error: message }).max(max, { error: message }));

const commonParams = z.strictObject(
  {
    sort: z.enum(["asc", "desc"], { error: "sort must be asc or desc." }).default("desc"),
    from: isoDate("from"),
    to: isoDate("to"),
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
      // Plates are stored without spaces and dashes.
      .transform((value) => escapeLike(normalizeVehicleNumber(value)))
      .optional(),
    id: idList("id"),
  },
  {
    error: (issue) =>
      issue.code === "unrecognized_keys"
        ? `Unknown parameter: ${issue.keys.join(", ")}.`
        : undefined,
  },
);

const isForwardRange = ({ from, to }: Pick<Params, "from" | "to">) =>
  !from || !to || Date.parse(from) <= Date.parse(isDateOnly(to) ? endOfDay(to) : to);
const REVERSED_RANGE = { error: "from must not be after to." };

export const weighmentParams = commonParams
  .extend({
    updated_from: isoDate("updated_from"),
    type: typeList(WEIGHMENT_TYPES),
    in_center_id: idList("in_center_id"),
    out_center_id: idList("out_center_id"),
  })
  .refine(isForwardRange, REVERSED_RANGE);

export const entryParams = commonParams
  .extend({ type: typeList(ENTRY_TYPES), center_id: idList("center_id") })
  .refine(isForwardRange, REVERSED_RANGE);
