import * as z from "zod";
import { getDefaultTableState, PAGE_SIZES, type TableItemState } from "@/lib/table/defaults";

const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const ALLOWED_PAGE_SIZES = new Set<number>(PAGE_SIZES);

const isoDateString = z.iso.datetime({ offset: true });

const persistedSortingSchema = z.array(
  z.strictObject({ id: z.string().min(1), desc: z.boolean() }),
);

const persistedDateRangeSchema = z
  .object({
    from: isoDateString.optional(),
    to: isoDateString.optional(),
  })
  .refine((range) => range.from !== undefined || range.to !== undefined);

type PersistedTableState = Partial<
  Pick<TableItemState, "dateRange" | "sorting" | "columnVisibility" | "filters"> & {
    pagination: { pageSize: number };
  }
>;
export type PersistedTablesPayload = { tables: Record<string, PersistedTableState> };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function sanitizeBoolRecord(raw: unknown): Record<string, boolean> {
  if (!isPlainObject(raw)) return {};
  const out: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!UNSAFE_KEYS.has(k) && typeof v === "boolean") out[k] = v;
  }
  return out;
}

function sanitizeStringRecord(raw: unknown): Record<string, string> {
  if (!isPlainObject(raw)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!UNSAFE_KEYS.has(k) && typeof v === "string" && v.length > 0) out[k] = v;
  }
  return out;
}

/** Validates saved table preferences and strips transient search/pageIndex and unsafe keys. */
export function sanitizePersistedTables(raw: unknown): PersistedTablesPayload {
  if (!isPlainObject(raw) || !isPlainObject(raw.tables)) return { tables: {} };
  const tables: Record<string, PersistedTableState> = {};
  for (const [tableId, entry] of Object.entries(raw.tables)) {
    if (UNSAFE_KEYS.has(tableId) || !isPlainObject(entry)) continue;
    const rawPageSize = isPlainObject(entry.pagination) ? entry.pagination.pageSize : undefined;
    const pageSize =
      typeof rawPageSize === "number" && ALLOWED_PAGE_SIZES.has(rawPageSize)
        ? rawPageSize
        : undefined;
    const sortingRes = persistedSortingSchema.safeParse(entry.sorting);
    const rangeRes = persistedDateRangeSchema.safeParse(entry.dateRange);
    tables[tableId] = {
      ...(rangeRes.success ? { dateRange: rangeRes.data } : {}),
      ...(sortingRes.success ? { sorting: sortingRes.data } : {}),
      ...(pageSize !== undefined ? { pagination: { pageSize } } : {}),
      columnVisibility: sanitizeBoolRecord(entry.columnVisibility),
      filters: sanitizeStringRecord(entry.filters),
    };
  }
  return { tables };
}

/**
 * Restores saved table state over the defaults, slice by slice, so a setting added since the
 * state was saved keeps its default while transient search and pageIndex always reset.
 */
export function mergePersistedTables<S extends { tables: Record<string, TableItemState> }>(
  persistedState: unknown,
  currentState: S,
): S {
  const { tables } = sanitizePersistedTables(persistedState);
  const mergedTables: Record<string, TableItemState> = {};
  for (const [tableId, saved] of Object.entries(tables)) {
    const defaultState = getDefaultTableState(tableId);
    mergedTables[tableId] = {
      ...defaultState,
      search: "",
      dateRange: saved.dateRange ?? defaultState.dateRange,
      sorting: saved.sorting ?? defaultState.sorting,
      pagination: {
        pageIndex: 0,
        pageSize: saved.pagination?.pageSize ?? defaultState.pagination.pageSize,
      },
      columnVisibility: {
        ...defaultState.columnVisibility,
        ...saved.columnVisibility,
      },
      filters: saved.filters ?? defaultState.filters,
    };
  }
  return {
    ...currentState,
    tables: mergedTables,
  };
}
