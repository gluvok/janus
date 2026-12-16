import { verifyPassword } from "better-auth/crypto";
import type { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { sha256Hex } from "@/device-ingest/center-auth";
import { ServiceError } from "@/server/http/errors";
import { createFactory } from "@/server/onboarding/create-factory";

import { asD1, openDb } from "../device-ingest/sqlite-d1";

let sqlite: DatabaseSync;

beforeEach(() => {
  sqlite = openDb();
});

afterEach(() => vi.restoreAllMocks());

const rows = <T>(sql: string, ...args: Array<string | number>) =>
  sqlite.prepare(sql).all(...args) as T[];

test("creates the factory, its admin and its centers, and returns the raw secrets once", async () => {
  const created = await createFactory(asD1(sqlite), { name: "Acme Sugar", centers: 2 });

  const [factory] = rows<{ id: number; name: string; api_key_hash: string }>(
    "SELECT id, name, api_key_hash FROM factories",
  );
  expect(created.factory).toEqual({ id: factory.id, name: "Acme Sugar" });
  expect(factory.api_key_hash).toMatch(/^[0-9a-f]{64}$/);

  expect(created.admin.username).toBe("acme_sugar_admin");
  // 12 random bytes as base64url: 16 characters, no padding.
  expect(created.admin.password).toMatch(/^[A-Za-z0-9_-]{16}$/);
  expect(created.centers.map((c) => c.name)).toEqual([
    "Center 1 of Acme Sugar",
    "Center 2 of Acme Sugar",
  ]);
  for (const center of created.centers) expect(center.api_key).toMatch(/^[0-9a-f]{64}$/);
  expect(new Set(created.centers.map((c) => c.api_key)).size).toBe(2);
});

test("the admin is an admin of the new factory and its hash verifies the returned password", async () => {
  const created = await createFactory(asD1(sqlite), { name: "Acme", centers: 1 });

  const [user] = rows<{
    id: string;
    name: string;
    username: string;
    role: string;
    factoryId: number;
  }>(`SELECT id, name, username, role, factoryId FROM "user"`);
  expect(user).toMatchObject({
    name: "Admin Acme",
    username: "acme_admin",
    role: "admin",
    factoryId: created.factory.id,
  });
  const [account] = rows<{ password: string; providerId: string }>(
    "SELECT password, providerId FROM account WHERE userId = ?",
    user.id,
  );
  expect(account.providerId).toBe("credential");
  expect(account.password).not.toContain(created.admin.password);
  expect(await verifyPassword({ hash: account.password, password: created.admin.password })).toBe(
    true,
  );
  expect(await verifyPassword({ hash: account.password, password: "wrong-password" })).toBe(false);
});

test("only SHA-256 digests of the center keys are stored, in the new factory", async () => {
  const created = await createFactory(asD1(sqlite), { name: "Acme", centers: 3 });

  const stored = rows<{ factory_id: number; name: string; api_key_hash: string }>(
    "SELECT factory_id, name, api_key_hash FROM centers ORDER BY id",
  );
  expect(stored).toEqual(
    await Promise.all(
      created.centers.map(async (c) => ({
        factory_id: created.factory.id,
        name: c.name,
        api_key_hash: await sha256Hex(c.api_key),
      })),
    ),
  );
  // Both the factory's own key and the centers' keys are returned once and stored as SHA-256 hashes.
  const [{ api_key_hash: factoryHash }] = rows<{ api_key_hash: string }>(
    "SELECT api_key_hash FROM factories",
  );
  expect(created.api_key).toMatch(/^[0-9a-f]{64}$/);
  expect(factoryHash).toBe(await sha256Hex(created.api_key));
  expect(stored.map((c) => c.api_key_hash)).not.toContain(factoryHash);
});

test("the maximum of 50 centers fits one batch", async () => {
  const created = await createFactory(asD1(sqlite), { name: "Acme", centers: 50 });

  expect(created.centers).toHaveLength(50);
  expect(rows<{ n: number }>("SELECT count(*) AS n FROM centers")[0].n).toBe(50);
});

test("a taken admin username is a 409 and writes nothing", async () => {
  await createFactory(asD1(sqlite), { name: "Acme", centers: 1 });

  const err = await createFactory(asD1(sqlite), { name: "ACME", centers: 2 }).catch(
    (e: unknown) => e,
  );

  expect(err).toBeInstanceOf(ServiceError);
  expect(err).toMatchObject({
    status: 409,
    message: 'The username "acme_admin" is already taken. Use a different factory name.',
  });
  expect(rows<{ n: number }>("SELECT count(*) AS n FROM factories")[0].n).toBe(1);
  expect(rows<{ n: number }>("SELECT count(*) AS n FROM centers")[0].n).toBe(1);
  expect(rows<{ n: number }>(`SELECT count(*) AS n FROM "user"`)[0].n).toBe(1);
  expect(rows<{ n: number }>("SELECT count(*) AS n FROM account")[0].n).toBe(1);
});

test("any other database failure is rethrown and rolls back the whole batch", async () => {
  // Every random byte is 0, so both center keys collide on the unique api_key_hash.
  vi.spyOn(crypto, "getRandomValues").mockImplementation((array) => array);

  const err = await createFactory(asD1(sqlite), { name: "Acme", centers: 2 }).catch(
    (e: unknown) => e,
  );

  expect(err).not.toBeInstanceOf(ServiceError);
  expect(String(err)).toMatch(/UNIQUE constraint failed: centers\.api_key_hash/);
  expect(rows<{ n: number }>("SELECT count(*) AS n FROM factories")[0].n).toBe(0);
  expect(rows<{ n: number }>(`SELECT count(*) AS n FROM "user"`)[0].n).toBe(0);
});
