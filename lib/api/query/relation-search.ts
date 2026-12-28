import "server-only";
import { supabase } from "@/lib/supabase";
import { internalError } from "../errors";
import {
  NUMERIC_SEARCH_REGEX,
  sanitizePostgrestSearch,
  type RelationIds,
  type RelationSearch,
} from "./search";

const MAX_RELATION_IDS = 100;

/**
 * Finds the factory's centers and users whose name (or username) contains `searchParam`, so a
 * search matches their id columns. A substring match on a joined name column in a view can't use
 * an index; these lookups use the trigram indexes, and the id lists they return can.
 */
export async function resolveRelationIds(
  factoryId: number,
  searchParam: string | null,
  relations: readonly RelationSearch[] = [],
): Promise<RelationIds> {
  const rawSearch = searchParam?.trim() ?? "";
  const search = sanitizePostgrestSearch(rawSearch);
  if (!search || relations.length === 0 || NUMERIC_SEARCH_REGEX.test(rawSearch)) return {};

  const pattern = `%${search}%`;
  const lookups = {
    centers: () =>
      supabase
        .from("centers")
        .select("id")
        .eq("factory_id", factoryId)
        .ilike("name", pattern)
        .limit(MAX_RELATION_IDS),
    users: () =>
      supabase
        .from("users")
        .select("id")
        .eq("factory_id", factoryId)
        .or(`name.ilike.${pattern},username.ilike.${pattern}`)
        .limit(MAX_RELATION_IDS),
  };

  const sources = [...new Set(relations.map((relation) => relation.source))];
  const idsBySource = new Map(
    await Promise.all(
      sources.map(async (source) => {
        const { data, error } = await lookups[source]();
        if (error) internalError(`[resolveRelationIds] ${source} lookup failed`, error);
        return [source, (data ?? []).map((row: { id: number }) => row.id)] as const;
      }),
    ),
  );

  return Object.fromEntries(
    relations.map(({ idColumn, source }) => [idColumn, idsBySource.get(source) ?? []]),
  );
}
