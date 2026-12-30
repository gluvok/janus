import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { expect, test } from "vitest";

const LIST_DIR = fileURLToPath(new URL("../../src/server/list/", import.meta.url));

test("no file under src/server/list uses sql.raw", () => {
  const files = readdirSync(LIST_DIR, { recursive: true, encoding: "utf8" }).filter((file) =>
    file.endsWith(".ts"),
  );
  expect(files).toEqual(
    expect.arrayContaining(["engine.ts", "parse.ts", "sources/automatic-entries.ts"]),
  );
  const offenders = files.filter((file) =>
    /sql\s*\.\s*raw\b/.test(readFileSync(LIST_DIR + file, "utf8")),
  );
  expect(offenders).toEqual([]);
});
