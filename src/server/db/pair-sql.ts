// Shared pairing SQL for automatic and manual records, replacing trigger_weighments_auto_populate.
// The prefix comes from this closed union only, never from input, so interpolating it is safe.

export type PairPrefix = "automatic" | "manual";

const NO_PLATE = "NO_PLATE_DETECTED";

/**
 * Head of an INSERT … SELECT of one weighment from entry aliases `i` (in) and `o` (out):
 * gross = max, tare = min, type inbound/outbound, or void on equal weights.
 * The caller appends `FROM … i … o WHERE …`.
 */
export const weighmentFromEntriesSql = (prefix: PairPrefix) =>
  `INSERT INTO ${prefix}_weighments (in_entry_id, out_entry_id, gross, tare, type)
SELECT i.id, o.id, max(i.weight, o.weight), min(i.weight, o.weight),
       CASE WHEN i.weight > o.weight THEN 'inbound'
            WHEN i.weight < o.weight THEN 'outbound'
            ELSE 'void' END`;

/** Nearest unlinked non-void entry with x's plate in factory ?2 on one side of x. */
const candidateSql = (prefix: PairPrefix, side: "<" | ">") =>
  `(SELECT e.id FROM ${prefix}_entries e JOIN centers ec ON ec.id = e.center_id
    WHERE ec.factory_id = ?2 AND e.vehicle_number = x.vehicle_number AND e.type <> 'void'
      AND e.id ${side} x.id
      AND NOT EXISTS (SELECT 1 FROM ${prefix}_weighments w WHERE (w.in_entry_id = e.id OR w.out_entry_id = e.id) AND w.type <> 'split')
    ORDER BY e.id ${side === "<" ? "DESC" : "ASC"} LIMIT 1)`;

/**
 * Re-matches entry ?1 in factory ?2: pairs it with the latest earlier candidate, else the earliest
 * later one, ordered (least, greatest). Inserts nothing when x is void, linked, outside the
 * factory, or either side is NO_PLATE (the old trigger raised there instead; F22 delta).
 */
export const rematchInsertSql = (prefix: PairPrefix) =>
  `${weighmentFromEntriesSql(prefix)}
FROM ${prefix}_entries x
JOIN centers xc ON xc.id = x.center_id
JOIN ${prefix}_entries c ON c.id = COALESCE(${candidateSql(prefix, "<")}, ${candidateSql(prefix, ">")})
JOIN centers cc ON cc.id = c.center_id
JOIN ${prefix}_entries i ON i.id = min(x.id, c.id)
JOIN ${prefix}_entries o ON o.id = max(x.id, c.id)
WHERE x.id = ?1 AND xc.factory_id = ?2 AND cc.factory_id = ?2
  AND x.type <> 'void' AND c.type <> 'void'
  AND x.vehicle_number <> '${NO_PLATE}' AND c.vehicle_number <> '${NO_PLATE}'
  AND NOT EXISTS (SELECT 1 FROM ${prefix}_weighments w WHERE (w.in_entry_id = x.id OR w.out_entry_id = x.id) AND w.type <> 'split');`;

const lastWeighment = (prefix: PairPrefix, column: string) =>
  `(SELECT w.${column} FROM ${prefix}_weighments w WHERE w.id = last_insert_rowid())`;

/**
 * Type sync for the weighment the statement right before inserted (F1); a no-op unless that
 * statement changed exactly one row. Void weighment: both entries void; else in → 'in', out → 'out'.
 * Writes only rows whose type changes.
 */
export const rematchTypeSyncSql = (prefix: PairPrefix) => {
  const target = `CASE WHEN ${lastWeighment(prefix, "type")} = 'void' THEN 'void'
            WHEN id = ${lastWeighment(prefix, "in_entry_id")} THEN 'in' ELSE 'out' END`;
  return `UPDATE ${prefix}_entries
SET type = ${target},
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE changes() = 1
  AND id IN (${lastWeighment(prefix, "in_entry_id")}, ${lastWeighment(prefix, "out_entry_id")})
  AND type <> ${target};`;
};
