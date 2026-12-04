import "server-only";
import type { NextResponse } from "next/server";
import { executePaginatedEntityQuery } from "./entity-query";
import { centersQueryOptions } from "./centers";
import { usersQueryOptions } from "./users";
import { executeAutomaticEntriesQuery, executeManualEntriesQuery } from "./entries";
import { executeAutomaticWeighmentsQuery, executeManualWeighmentsQuery } from "./weighments";
import { executeChangelogsQuery } from "./changelogs";

type TableQuery = (request: Request, factoryId: number) => Promise<NextResponse>;

// The same reads the tables' GET Route Handlers make, by table id.
const TABLE_QUERIES: Record<string, TableQuery> = {
  centers: (request, factoryId) =>
    executePaginatedEntityQuery(centersQueryOptions(request, factoryId)),
  users: (request, factoryId) => executePaginatedEntityQuery(usersQueryOptions(request, factoryId)),
  automatic_entries: executeAutomaticEntriesQuery,
  manual_entries: executeManualEntriesQuery,
  automatic_weighments: executeAutomaticWeighmentsQuery,
  manual_weighments: executeManualWeighmentsQuery,
  automatic_changelogs: (request, factoryId) =>
    executeChangelogsQuery(request, factoryId, "automatic"),
  manual_changelogs: (request, factoryId) => executeChangelogsQuery(request, factoryId, "manual"),
};

/**
 * One page of a table for the signed-in factory, read on the server with the params the
 * browser would send to the table's Route Handler, so it can seed the browser's query cache.
 */
export async function fetchTablePage(
  tableId: string,
  params: Record<string, unknown>,
  factoryId: number,
): Promise<{ data: unknown[]; totalCount: number }> {
  const query = TABLE_QUERIES[tableId];
  if (!query) throw new Error(`No server read for table "${tableId}".`);
  const search = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
  const response = await query(new Request(`http://table.internal/?${search}`), factoryId);
  if (!response.ok) throw new Error(`Table read failed (${response.status}).`);
  return response.json();
}
