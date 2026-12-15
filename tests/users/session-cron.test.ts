import fc from "fast-check";
import type { DatabaseSync } from "node:sqlite";
import { describe, expect, it, vi } from "vitest";

import deleteExpiredSessions, { cron } from "../../crons/delete-expired-sessions.ts";
import { asD1, openDb } from "../device-ingest/sqlite-d1";

vi.mock("void", () => ({ defineScheduled: <T>(handler: T) => handler }));

const NOW = Date.UTC(2030, 0, 1);

function seed(expiresAt: number[]) {
  const sqlite = openDb();
  sqlite.exec(
    `INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt, role, factoryId)
     VALUES ('u1', 'n', 'u1@janus.invalid', 0, 0, 0, 'operator', 1)`,
  );
  const insert = sqlite.prepare(
    `INSERT INTO session (id, expiresAt, token, createdAt, updatedAt, userId) VALUES (?, ?, ?, 0, 0, 'u1')`,
  );
  expiresAt.forEach((at, i) => insert.run(`s${i}`, at, `t${i}`));
  return sqlite;
}

async function runJob(sqlite: DatabaseSync, scheduledTime = NOW) {
  const controller = { scheduledTime, cron, noRetry: () => {} } as ScheduledController;
  await deleteExpiredSessions(controller, { DB: asD1(sqlite) } as never, {} as ExecutionContext);
}

const remaining = (sqlite: DatabaseSync) =>
  sqlite
    .prepare(`SELECT id, expiresAt FROM session ORDER BY id`)
    .all()
    .map((r) => ({ id: r.id, expiresAt: r.expiresAt }));

describe("crons/delete-expired-sessions", () => {
  it("runs hourly", () => {
    expect(cron).toBe("0 * * * *");
  });

  it("deletes the 3 expired sessions, keeps the live one, and a second run changes nothing", async () => {
    const sqlite = seed([NOW - 1, NOW - 86_400_000, NOW - 5, NOW + 60_000]);

    await runJob(sqlite);
    expect(remaining(sqlite)).toEqual([{ id: "s3", expiresAt: NOW + 60_000 }]);

    await runJob(sqlite);
    expect(remaining(sqlite)).toEqual([{ id: "s3", expiresAt: NOW + 60_000 }]);
  });

  it("keeps exactly the sessions with expiresAt >= scheduledTime, and is idempotent", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.integer({ min: -5, max: 5 }), { maxLength: 30 }),
        async (offsets) => {
          const sqlite = seed(offsets.map((o) => NOW + o));
          const expected = offsets
            .map((o, i) => ({ id: `s${i}`, expiresAt: NOW + o }))
            .filter((s) => s.expiresAt >= NOW)
            .sort((a, b) => a.id.localeCompare(b.id));

          await runJob(sqlite);
          const once = remaining(sqlite);
          await runJob(sqlite);

          expect(once).toEqual(expected);
          expect(remaining(sqlite)).toEqual(once);
        },
      ),
      { numRuns: 50 },
    );
  });
});
