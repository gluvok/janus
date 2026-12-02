import { getErrorMessage } from "@/lib/utils";

/** What a table request settles to. It never rejects: a failure arrives as `error`. */
export interface TableResult<TData> {
  data: TData[];
  totalCount: number;
  error: string | null;
}

interface TableRequest {
  promise: Promise<TableResult<unknown>>;
  /** Set once the response is in. */
  settledAt?: number;
}

/** Requests older than this are refreshed when their table is shown again. */
const STALE_AFTER_MS = 2000;

/**
 * A table renders with two keys while new rows load (the one on screen and the one being
 * fetched), so more than the latest request has to stay readable.
 */
const KEPT_PER_TABLE = 3;

const requests = new Map<string, Map<string, TableRequest>>();

/**
 * The request for `key`, started on first read and kept so every render of the table
 * reads the same promise. React's `use` needs that to tell a pending read from a new one.
 */
export function readTableRequest<TData>(
  tableId: string,
  key: string,
  load: () => Promise<{ data: TData[]; totalCount: number }>,
): Promise<TableResult<TData>> {
  let forTable = requests.get(tableId);
  if (!forTable) {
    forTable = new Map();
    requests.set(tableId, forTable);
  }

  let request = forTable.get(key);
  if (!request) {
    const started: TableRequest = {
      promise: load().then(
        (res) => ({ data: res.data ?? [], totalCount: res.totalCount ?? 0, error: null }),
        (err: unknown) => ({
          data: [],
          totalCount: 0,
          error: getErrorMessage(err, "An unexpected error occurred."),
        }),
      ),
    };
    void started.promise.then(() => {
      started.settledAt = Date.now();
    });
    request = started;
    forTable.set(key, request);
    for (const oldKey of forTable.keys()) {
      if (forTable.size <= KEPT_PER_TABLE) break;
      forTable.delete(oldKey);
    }
  }
  return request.promise as Promise<TableResult<TData>>;
}

/** True when the rows held for `key` were fetched long enough ago to be worth re-reading. */
export function isTableRequestStale(tableId: string, key: string): boolean {
  const request = requests.get(tableId)?.get(key);
  return request?.settledAt !== undefined && Date.now() - request.settledAt > STALE_AFTER_MS;
}
