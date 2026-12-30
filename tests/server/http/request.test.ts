import { expect, test } from "vitest";
import * as z from "zod";

import { ServiceError } from "@/server/http/errors";
import { parseInput, parseJson, parseJsonBody } from "@/server/http/request";

// Ported from the parseJsonBody half of MIG/tests/api-handler.test.ts.
const post = (contentType: string | null, body: string) =>
  new Request("http://localhost/api", {
    method: "POST",
    headers: contentType ? { "content-type": contentType } : {},
    body,
  });

test("a JSON body is read only when it is sent as application/json", async () => {
  const body = JSON.stringify({ id: 1 });

  expect(await parseJsonBody(post("application/json", body))).toEqual({ id: 1 });
  expect(await parseJsonBody(post("application/json; charset=utf-8", body))).toEqual({ id: 1 });
  expect(await parseJsonBody(post("Application/JSON", body))).toEqual({ id: 1 });
  // What a cross-site HTML form can send without a preflight.
  expect(await parseJsonBody(post("text/plain", body))).toBeNull();
  expect(await parseJsonBody(post("application/x-www-form-urlencoded", body))).toBeNull();
  expect(await parseJsonBody(post(null, body))).toBeNull();
});

test("a malformed JSON body reads as null", async () => {
  expect(await parseJsonBody(post("application/json", "{"))).toBeNull();
});

const idSchema = z.strictObject({
  id: z.int32().positive({ error: "Record ID must be a positive integer" }),
});

test("parseInput returns the parsed value", () => {
  expect(parseInput(idSchema, { id: 7 })).toEqual({ id: 7 });
});

test("parseInput rejects with a 400 carrying the first issue's message", () => {
  const thrown = (() => {
    try {
      parseInput(idSchema, { id: -1 });
    } catch (err: unknown) {
      return err;
    }
  })();

  expect(thrown).toBeInstanceOf(ServiceError);
  expect(thrown).toMatchObject({ status: 400, message: "Record ID must be a positive integer" });
});

test("parseJson validates the body, and a non-JSON body is a 400", async () => {
  expect(await parseJson(post("application/json", '{"id":3}'), idSchema)).toEqual({ id: 3 });
  await expect(parseJson(post("text/plain", '{"id":3}'), idSchema)).rejects.toMatchObject({
    status: 400,
  });
});
