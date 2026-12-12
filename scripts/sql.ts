/**
 * Renders typed rows to SQLite INSERT statements and runs SQL through the Void CLI, so one
 * code path seeds the local D1 database and, with `remote`, the deployed one.
 */

import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { accountTable, userTable } from "@auth-schema";
import type * as schema from "../db/schema.ts";

type Insert<T extends { $inferInsert: unknown }> = T["$inferInsert"];

interface Tables {
  user: Insert<typeof userTable>;
  account: Insert<typeof accountTable>;
  factories: Insert<typeof schema.factories>;
  centers: Insert<typeof schema.centers>;
  support_requests: Insert<typeof schema.supportRequests>;
  automatic_entries: Insert<typeof schema.automaticEntries>;
  manual_entries: Insert<typeof schema.manualEntries>;
  automatic_weighments: Insert<typeof schema.automaticWeighments>;
  manual_weighments: Insert<typeof schema.manualWeighments>;
  automatic_changelogs: Insert<typeof schema.automaticChangelogs>;
  manual_changelogs: Insert<typeof schema.manualChangelogs>;
}

/** A SQL expression inserted as written, such as a subselect for an id not known yet. */
export class Raw {
  readonly sql: string;
  constructor(sql: string) {
    this.sql = sql;
  }
}

export type Row<K extends keyof Tables> = { [C in keyof Tables[K]]: Tables[K][C] | Raw };

// Better Auth's tables name columns in camelCase; the app's tables use snake_case.
const CAMEL_CASE_TABLES = new Set<keyof Tables>(["user", "account"]);
const toSnake = (key: string) => key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

// D1 rejects statements over 100 KB.
const MAX_STATEMENT_BYTES = 90_000;

export function literal(value: unknown): string {
  if (value instanceof Raw) return value.sql;
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "boolean") return value ? "1" : "0";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error(`Cannot store ${value} in SQLite`);
    return String(value);
  }
  if (value instanceof Date) return String(value.getTime());
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return `'${text.replaceAll("'", "''")}'`;
}

/** INSERT statements for `rows`, split to stay under D1's statement size limit. */
export function insertSql<K extends keyof Tables>(table: K, rows: Row<K>[]): string[] {
  if (rows.length === 0) return [];
  const keys = Object.keys(rows[0]);
  const columns = keys.map((k) => `"${CAMEL_CASE_TABLES.has(table) ? k : toSnake(k)}"`).join(", ");
  const head = `INSERT INTO "${table}" (${columns}) VALUES\n`;

  const statements: string[] = [];
  let tuples: string[] = [];
  let size = head.length;
  for (const row of rows) {
    const rowKeys = Object.keys(row);
    if (rowKeys.length !== keys.length || rowKeys.some((k, i) => k !== keys[i])) {
      throw new Error(`Rows for ${table} must all set the same columns in the same order`);
    }
    const values = row as Record<string, unknown>;
    const tuple = `(${keys.map((k) => literal(values[k])).join(", ")})`;
    if (tuples.length > 0 && size + tuple.length + 2 > MAX_STATEMENT_BYTES) {
      statements.push(`${head}${tuples.join(",\n")};`);
      tuples = [];
      size = head.length;
    }
    tuples.push(tuple);
    size += tuple.length + 2;
  }
  statements.push(`${head}${tuples.join(",\n")};`);
  return statements;
}

export interface Target {
  remote: boolean;
}

function voidDbExecute(args: string[], target: Target, capture: boolean) {
  const result = spawnSync(
    "pnpm",
    ["exec", "void", "db", "execute", ...(target.remote ? ["--remote", "--yes"] : []), ...args],
    { stdio: capture ? ["inherit", "pipe", "inherit"] : "inherit", encoding: "utf8" },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`void db execute exited with ${result.status}`);
  return result.stdout;
}

/**
 * The statements as one script. Locally they are wrapped in a transaction, so a failure
 * leaves nothing behind. D1 refuses BEGIN, so a remote script is not wrapped; the seeds only
 * write to an empty remote database, which can be reset if a run fails part way.
 */
function sqlScript(statements: string[], target: Target): string {
  const body = statements.join("\n");
  return `${target.remote ? body : `BEGIN;\n${body}\nCOMMIT;`}\n`;
}

export function runSql(statements: string[], target: Target): void {
  if (statements.length === 0) return;
  const script = sqlScript(statements, target);
  const dir = mkdtempSync(join(tmpdir(), "janus-seed-"));
  try {
    const file = join(dir, "seed.sql");
    writeFileSync(file, script);
    voidDbExecute(["--file", file], target, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Rows returned by each statement of `sql`. */
export function queryJson<T = Record<string, unknown>>(sql: string, target: Target): T[][] {
  const stdout = voidDbExecute(["--json", sql], target, true);
  const results = JSON.parse(stdout) as Array<{ results: T[] }>;
  return results.map((r) => r.results);
}

/** Whether every app and auth table is empty; seeds that assign ids refuse to run otherwise. */
export function isEmpty(target: Target): boolean {
  const tables: Array<keyof Tables> = [
    "factories",
    "user",
    "centers",
    "automatic_entries",
    "manual_entries",
  ];
  const sql = tables
    .map((t) => `SELECT '${t}' AS t, count(*) AS n FROM "${t}"`)
    .join(" UNION ALL ");
  const [rows] = queryJson<{ t: string; n: number }>(sql, target);
  return rows.every((r) => r.n === 0);
}

export function parseTarget(argv: readonly string[]): Target {
  return { remote: argv.includes("--remote") };
}
