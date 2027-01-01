import { AxiosError } from "axios";
import { expect, test } from "vitest";
import * as z from "zod";
import { getErrorMessage, UserFacingError } from "@/lib/http";
import { apiError } from "./helpers/api-error.ts";

const FALLBACK = "Couldn’t save. Try again.";

test("the API's own message is shown", () => {
  expect(getErrorMessage(apiError({ error: "Name is taken." }), FALLBACK)).toBe("Name is taken.");
});

test("a request that got no answer blames the connection, not the inputs", () => {
  expect(getErrorMessage(new AxiosError("Network Error"), FALLBACK)).toBe(
    "Couldn’t reach the server. Check your connection and try again.",
  );
});

test("a caller can say what a lost reply means for its own request", () => {
  const noReply = "It may already have been saved.";
  expect(getErrorMessage(new AxiosError("Network Error"), FALLBACK, noReply)).toBe(noReply);
  expect(getErrorMessage(apiError({}, 502), FALLBACK, noReply)).toBe(FALLBACK);
});

test("a gateway's error page shows the caller's message", () => {
  for (const data of [
    "<html>502 Bad Gateway</html>",
    { error: "" },
    { error: { code: 1 } },
    null,
  ]) {
    expect(getErrorMessage(apiError(data, 502), FALLBACK)).toBe(FALLBACK);
  }
});

test("only errors written for users show their own text", () => {
  expect(getErrorMessage(new UserFacingError("Entry #4 could not be found."), FALLBACK)).toBe(
    "Entry #4 could not be found.",
  );
  expect(getErrorMessage(z.string().safeParse(1).error, FALLBACK)).toBe(FALLBACK);
  expect(getErrorMessage(new TypeError("x is undefined"), FALLBACK)).toBe(FALLBACK);
  expect(getErrorMessage(undefined, FALLBACK)).toBe(FALLBACK);
});
