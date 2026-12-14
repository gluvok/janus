// Device ingest pairing: one D1 batch (one transaction) records a reading and, when it is the
// second reading of a plate, its weighment. SQL from design record 0001 ("Pairing algorithm").
// Params: ?1 center_id, ?2 factory_id, ?3 vehicle_number, ?4 weight (kg), ?5 images JSON,
// ?6 idempotency_key (lowercase), ?7 created_at.

/** S1: insert if the key is new; in/out from the pre-insert candidate. RETURNING 1 row when created. */
export const INSERT_ENTRY_SQL = `INSERT INTO automatic_entries (center_id, vehicle_number, weight, type, images, idempotency_key, created_at)
SELECT ?1, ?3, ?4,
       CASE WHEN ?3 <> 'NO_PLATE_DETECTED'
             AND cand.id IS NOT NULL
             AND NOT EXISTS (SELECT 1 FROM automatic_weighments w
                             WHERE w.in_entry_id = cand.id OR w.out_entry_id = cand.id)
            THEN 'out' ELSE 'in' END,
       ?5, ?6, ?7
FROM (SELECT (SELECT e.id
              FROM automatic_entries e JOIN centers c ON c.id = e.center_id
              WHERE c.factory_id = ?2 AND e.vehicle_number = ?3 AND e.type <> 'void'
              ORDER BY e.id DESC LIMIT 1) AS id) AS cand
WHERE NOT EXISTS (SELECT 1 FROM automatic_entries WHERE idempotency_key = ?6)
RETURNING id;`;

/** S2: create the weighment when the keyed entry is this center's unpaired `out`. */
export const INSERT_WEIGHMENT_SQL = `INSERT INTO automatic_weighments (in_entry_id, out_entry_id, gross, tare, type)
SELECT i.id, o.id, max(i.weight, o.weight), min(i.weight, o.weight),
       CASE WHEN i.weight > o.weight THEN 'inbound'
            WHEN i.weight < o.weight THEN 'outbound'
            ELSE 'void' END
FROM automatic_entries o
JOIN automatic_entries i ON i.id = (
  SELECT e.id FROM automatic_entries e JOIN centers c ON c.id = e.center_id
  WHERE c.factory_id = ?2 AND e.vehicle_number = o.vehicle_number
    AND e.type <> 'void' AND e.id < o.id
  ORDER BY e.id DESC LIMIT 1)
WHERE o.idempotency_key = ?6 AND o.center_id = ?1 AND o.type = 'out'
  AND o.vehicle_number <> 'NO_PLATE_DETECTED'
  AND NOT EXISTS (SELECT 1 FROM automatic_weighments w WHERE w.in_entry_id = o.id OR w.out_entry_id = o.id)
  AND NOT EXISTS (SELECT 1 FROM automatic_weighments w WHERE w.in_entry_id = i.id OR w.out_entry_id = i.id);`;

/** S3: equal weights void both entries. */
export const VOID_EQUAL_SQL = `UPDATE automatic_entries
SET type = 'void', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE type <> 'void'
  AND EXISTS (SELECT 1 FROM automatic_weighments w JOIN automatic_entries o ON o.id = w.out_entry_id
              WHERE o.idempotency_key = ?6 AND o.center_id = ?1 AND w.type = 'void'
                AND automatic_entries.id IN (w.in_entry_id, w.out_entry_id));`;

/** S4: retype the paired in-entry out to in; never un-voids. */
export const RETYPE_IN_SQL = `UPDATE automatic_entries
SET type = 'in', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE type = 'out'
  AND id = (SELECT w.in_entry_id FROM automatic_weighments w JOIN automatic_entries o ON o.id = w.out_entry_id
            WHERE o.idempotency_key = ?6 AND o.center_id = ?1 AND w.type <> 'void');`;

/** S5: read back the keyed entry and its weighment. */
export const READ_BACK_SQL = `SELECT e.id AS entry_id, e.center_id, e.type, w.id AS weighment_id
FROM automatic_entries e
LEFT JOIN automatic_weighments w ON w.in_entry_id = e.id OR w.out_entry_id = e.id
WHERE e.idempotency_key = ?6;`;

export const INGEST_SQL = [
  INSERT_ENTRY_SQL,
  INSERT_WEIGHMENT_SQL,
  VOID_EQUAL_SQL,
  RETYPE_IN_SQL,
  READ_BACK_SQL,
] as const;

export interface IngestParams {
  centerId: number;
  factoryId: number;
  vehicleNumber: string;
  weight: number;
  images: string;
  idempotencyKey: string;
  createdAt: string;
}

export interface IngestRow {
  entry_id: number;
  center_id: number;
  type: "in" | "out" | "void";
  weighment_id: number | null;
}

/** Highest ?NNN in a statement: SQLite rejects values bound past it. */
const highestParam = (sql: string) =>
  Math.max(...Array.from(sql.matchAll(/\?(\d+)/g), (m) => Number(m[1])));

/** Runs S1-S5 as one batch. `created` is false on a replay; `row` is undefined only if read-back found nothing. */
export async function recordAutomaticEntry(
  d1: D1Database,
  p: IngestParams,
): Promise<{ created: boolean; row: IngestRow | undefined }> {
  const values = [
    p.centerId,
    p.factoryId,
    p.vehicleNumber,
    p.weight,
    p.images,
    p.idempotencyKey,
    p.createdAt,
  ];
  const statements = INGEST_SQL.map((sql) =>
    d1.prepare(sql).bind(...values.slice(0, highestParam(sql))),
  );
  const results = await d1.batch(statements);
  return {
    created: results[0].results.length === 1,
    row: results[4].results[0] as IngestRow | undefined,
  };
}
