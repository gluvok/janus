// Factory Read API v1 (/api/v1): strict query validation, x-api-key factory auth, rate
// limiting, list-engine execution, and public serialization.
import * as z from "zod";
import type { CloudContext } from "void";

import { ENTRY_TYPES, type Entry } from "@/schemas/entries";
import { WEIGHMENT_TYPES, type Weighment } from "@/schemas/weighments";
import { authorizeFactoryByKey, type AuthenticatedFactory } from "@/server/auth/factory-auth";
import { ServiceError, toErrorResponse } from "@/server/http/errors";
import { runList, type ListDb, type ListSource } from "@/server/list/engine";
import { automaticEntriesSource } from "@/server/list/sources/automatic-entries";
import { automaticWeighmentsSource } from "@/server/list/sources/automatic-weighments";
import { manualEntriesSource } from "@/server/list/sources/manual-entries";
import { manualWeighmentsSource } from "@/server/list/sources/manual-weighments";
import { enforceRateLimit } from "@/server/rate-limit/enforce";

import { toPublicEntry, toPublicWeighment, type Mode } from "./serialize";

export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 100;
/** Most ids one id filter takes. */
export const MAX_IDS = 100;
const MAX_PAGE = Math.floor(Number.MAX_SAFE_INTEGER / MAX_PAGE_SIZE);
const BAD_REQUEST = 400;

/** One v1 list: the list source per mode and the strict filters it exposes. */
export interface RecordList<TRow> {
  sources: Record<Mode, ListSource<never, TRow>>;
  idFilters: readonly string[];
  types: readonly string[];
  toPublic: (row: TRow, mode: Mode, origin: string) => unknown;
}

export const weighmentsList: RecordList<Weighment> = {
  sources: {
    automatic: automaticWeighmentsSource as ListSource<never, Weighment>,
    manual: manualWeighmentsSource as ListSource<never, Weighment>,
  },
  idFilters: ["id", "in_center_id", "out_center_id"],
  types: WEIGHMENT_TYPES,
  toPublic: toPublicWeighment,
};

export const entriesList: RecordList<Entry> = {
  sources: {
    automatic: automaticEntriesSource as ListSource<never, Entry>,
    manual: manualEntriesSource as ListSource<never, Entry>,
  },
  idFilters: ["id", "center_id"],
  types: ENTRY_TYPES,
  toPublic: toPublicEntry,
};

const ERROR_CODES: Partial<Record<number, string>> = {
  400: "invalid_parameter",
  401: "unauthorized",
  429: "rate_limited",
  500: "internal_error",
};

/** Attaches `Cache-Control: private, no-store` and `WWW-Authenticate` on 401. */
export function withFactoryApiHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "private, no-store");
  if (response.status === 401) {
    headers.set("WWW-Authenticate", 'ApiKey header="x-api-key"');
  }
  return new Response(response.body, { status: response.status, headers });
}

/** Adds `code` to the usual `{ error }` body, keeping its status and headers. */
export async function withFactoryErrorCode(response: Response): Promise<Response> {
  const body = (await response.json()) as { error: string };
  return withFactoryApiHeaders(
    Response.json(
      { error: body.error, code: ERROR_CODES[response.status] ?? "error" },
      { status: response.status, headers: response.headers },
    ),
  );
}

/** Authenticates the factory key, enforces `factory_api` rate limits, and formats errors for v1. */
export function withFactoryApi(
  deps: { getD1: () => D1Database },
  handler: (request: Request, factory: AuthenticatedFactory) => Promise<Response>,
): (c: CloudContext) => Promise<Response> {
  return async (c) => {
    try {
      const auth = await authorizeFactoryByKey(deps.getD1(), c.req.raw);
      if (auth instanceof Response) return await withFactoryErrorCode(auth);

      const limited = await enforceRateLimit("factory_api", String(auth.id));
      if (limited) return await withFactoryErrorCode(limited);

      return withFactoryApiHeaders(await handler(c.req.raw, auth));
    } catch (err: unknown) {
      return await withFactoryErrorCode(toErrorResponse(err));
    }
  };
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

type ListFilters = Omit<RecordList<unknown>, "sources" | "toPublic">;

function paramsSchema(list: ListFilters) {
  const shape: Record<string, z.ZodType> = {
    sort: z.enum(["asc", "desc"], { error: "sort must be asc or desc." }).default("desc"),
    from: isoDate("from").optional(),
    to: isoDate("to").optional(),
    page: wholeNumber("page must be a whole number from 1.", MAX_PAGE).default(1),
    page_size: wholeNumber(
      `page_size must be a whole number from 1 to ${MAX_PAGE_SIZE}.`,
      MAX_PAGE_SIZE,
    ).default(DEFAULT_PAGE_SIZE),
    vehicle_number: z
      .string()
      .max(20, { error: "vehicle_number must be at most 20 characters." })
      .transform((value) =>
        value
          .replace(/[,()\\"*]/g, "")
          // oxlint-disable-next-line no-control-regex -- strip control chars as in MIG
          .replace(/[\r\n\t\0]/g, " ")
          .trim(),
      )
      .refine((value) => /[a-z0-9]/i.test(value), {
        error: "vehicle_number must hold at least one letter or digit.",
      })
      .optional(),
    type: commaList(
      z.enum(list.types as [string, ...string[]]),
      `type must be a comma-separated list of: ${list.types.join(", ")}.`,
      Number.MAX_SAFE_INTEGER,
    ).optional(),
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

interface Params {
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
function singleValuedParams(searchParams: URLSearchParams): Record<string, string> {
  const params: Record<string, string> = {};
  for (const [name, value] of searchParams) {
    if (Object.hasOwn(params, name)) {
      throw new ServiceError(
        `${name} was sent more than once: send it once, as a comma-separated list where it takes several values.`,
        BAD_REQUEST,
      );
    }
    params[name] = value;
  }
  return params;
}

const isDateOnly = (value: string) => !value.includes("T");

function toListParams<TRow>(list: RecordList<TRow>, params: Params, now: string): URLSearchParams {
  const query = new URLSearchParams({
    page: String(params.page),
    page_size: String(params.page_size),
    sort: params.sort === "asc" ? "created_at.asc,id.asc" : "created_at.desc,id.desc",
  });
  if (params.from) {
    query.set("from", isDateOnly(params.from) ? params.from : new Date(params.from).toISOString());
  }
  const to = params.to ?? now;
  query.set("to", isDateOnly(to) ? to : new Date(to).toISOString());

  if (params.vehicle_number) query.set("vehicle_number", params.vehicle_number);
  if (params.type) query.set("type", params.type.join(","));
  for (const name of list.idFilters) {
    const ids = params[name] as number[] | undefined;
    if (ids) query.set(name, ids.join(","));
  }
  return query;
}

/** One page of a factory's weighments or entries in one mode, newest first unless `sort=asc`. */
export async function readRecords<TRow>(
  request: Request,
  db: ListDb,
  factoryId: number,
  list: RecordList<TRow>,
  mode: Mode,
): Promise<Response> {
  const url = new URL(request.url);
  const raw = singleValuedParams(url.searchParams);
  const parsed = paramsSchema(list).safeParse(raw);
  if (!parsed.success) {
    throw new ServiceError(parsed.error.issues[0]?.message ?? "Invalid parameter.", BAD_REQUEST);
  }
  const params = parsed.data as Params;
  const now = new Date().toISOString();
  const result = await runList(db, list.sources[mode], toListParams(list, params, now), factoryId);
  return Response.json({
    ...result,
    data: result.data.map((row) => list.toPublic(row, mode, url.origin)),
  });
}
