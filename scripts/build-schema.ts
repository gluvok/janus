/**
 * @file scripts/build-schema.ts
 * @description Joins the numbered files in schema/ (in filename order) into schema.sql, the
 * single paste-ready file for the Supabase SQL editor. Edit schema/*.sql, then run
 * `pnpm schema:build`.
 */

import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const schemaDir = path.join(root, "schema");

const HEADER =
  "-- GENERATED FILE: do not edit. Edit the files in schema/ and run `pnpm schema:build`.\n\n";

const files = fs
  .readdirSync(schemaDir)
  .filter((name) => name.endsWith(".sql"))
  .sort();

const body = files.map((name) => fs.readFileSync(path.join(schemaDir, name), "utf8")).join("");
fs.writeFileSync(path.join(root, "schema.sql"), HEADER + body);

console.log(`Built schema.sql from ${files.length} files: ${files.join(", ")}`);
