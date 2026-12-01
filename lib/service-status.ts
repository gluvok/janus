import { supabase } from "@/lib/supabase";

export interface PlatformCheck {
  ok: boolean;
  latencyMs: number;
}

export interface CenterFeed {
  id: number;
  name: string;
  lastReadingAt: string | null;
  readingsLast24h: number;
  /** True when this center's feed could not be read. */
  unavailable?: boolean;
}

export interface ServiceStatus {
  database: PlatformCheck;
  storage: PlatformCheck;
  /** Null when the database could not be reached. */
  centers: CenterFeed[] | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

async function timed<T extends { error: unknown }>(
  run: () => PromiseLike<T>,
): Promise<{ result: T; check: PlatformCheck }> {
  const startedAt = performance.now();
  const result = await run();
  return {
    result,
    check: { ok: !result.error, latencyMs: Math.round(performance.now() - startedAt) },
  };
}

async function getCenterFeed(center: { id: number; name: string }): Promise<CenterFeed> {
  const since = new Date(Date.now() - DAY_MS).toISOString();
  const [latest, recent] = await Promise.all([
    supabase
      .from("automatic_entries")
      .select("created_at")
      .eq("center_id", center.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("automatic_entries")
      .select("id", { count: "exact", head: true })
      .eq("center_id", center.id)
      .gte("created_at", since),
  ]);
  if (latest.error || recent.error) {
    console.error("[getCenterFeed] Feed lookup failed:", latest.error ?? recent.error);
    return { ...center, lastReadingAt: null, readingsLast24h: 0, unavailable: true };
  }

  return {
    ...center,
    lastReadingAt: latest.data?.created_at ?? null,
    readingsLast24h: recent.count ?? 0,
  };
}

/** Health of what a factory depends on: the database, photo storage and each center's feed. */
export async function getServiceStatus(factoryId: number): Promise<ServiceStatus> {
  const [database, storage] = await Promise.all([
    timed(() =>
      supabase.from("centers").select("id, name").eq("factory_id", factoryId).order("name"),
    ),
    timed(() => supabase.storage.from("mesto").list("", { limit: 1 })),
  ]);

  const centers = database.result.data
    ? await Promise.all(database.result.data.map(getCenterFeed))
    : null;

  return { database: database.check, storage: storage.check, centers };
}
