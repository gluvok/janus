import type { PGlite } from "@electric-sql/pglite";

type Row = Record<string, unknown>;

/** The parts of supabase-js that scripts/ and the route tests use, run against the PGlite database. */
export function pgliteSupabase(db: PGlite) {
  const run = async (sql: string, params: unknown[]) => {
    try {
      const { rows } = await db.query<Row>(sql, params);
      return { data: rows, count: rows.length, error: null };
    } catch (error) {
      return { data: null, count: null, error };
    }
  };

  const from = (table: string) => {
    let action = (_where: string) => "";
    const params: unknown[] = [];
    const conditions: string[] = [];
    let returning = "";
    const param = (value: unknown) => `$${params.push(value)}`;
    const where = (column: string, operator: string, value: unknown) => {
      conditions.push(`${column} ${operator.replace("?", param(value))}`);
      return query;
    };
    const query = {
      select: (columns = "*") => {
        returning = ` RETURNING ${columns}`;
        return query;
      },
      insert: (rows: Row[]) => {
        const columns = Object.keys(rows[0]);
        const values = rows.map((row) => `(${columns.map((c) => param(row[c])).join(", ")})`);
        action = () => `INSERT INTO ${table} (${columns.join(", ")}) VALUES ${values.join(", ")}`;
        return query;
      },
      update: (row: Row) => {
        const set = Object.entries(row).map(([column, value]) => `${column} = ${param(value)}`);
        action = (filter) => `UPDATE ${table} SET ${set.join(", ")}${filter}`;
        return query;
      },
      eq: (column: string, value: unknown) => where(column, "= ?", value),
      in: (column: string, values: unknown[]) => where(column, "= ANY (?)", values),
      like: (column: string, pattern: string) => where(column, "LIKE ?", pattern),
      // oxlint-disable-next-line unicorn/no-thenable -- a supabase-js query runs when awaited
      then: (resolve: (result: unknown) => unknown) => {
        const filter = conditions.length > 0 ? ` WHERE ${conditions.join(" AND ")}` : "";
        const sql = action(filter);
        const text = sql
          ? sql + returning
          : `SELECT ${returning.slice(" RETURNING ".length)} FROM ${table}${filter}`;
        return run(text, params).then(resolve);
      },
    };
    return query;
  };

  const rpc = async (name: string, args: Row) => {
    const names = Object.keys(args);
    const { data, error } = await run(
      `SELECT ${name}(${names.map((arg, i) => `${arg} => $${i + 1}`).join(", ")}) AS result`,
      Object.values(args),
    );
    return { data: data?.[0].result ?? null, error };
  };

  return { from, rpc };
}
