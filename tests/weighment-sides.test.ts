import { expect, test } from "vitest";
import {
  partnerDirection,
  weighmentCreator,
  weighmentSide,
} from "../lib/schemas/weighments/sides.ts";
import { automaticWeighment, manualWeighment } from "./helpers/factory-api-records.ts";

test("weighmentSide reads one reading's columns", () => {
  // Unlike the entry's time, so reading the wrong column shows.
  const out_entry_updated_at = "2026-12-14T06:01:00+00:00";
  expect(weighmentSide({ ...automaticWeighment, out_entry_updated_at }, "out")).toEqual({
    entryId: 917,
    weight: 7210,
    time: "2026-12-14T05:40:51+00:00",
    center: { id: 4, name: "South Gate" },
    images: ["https://img/out.jpg"],
    entryUpdatedAt: out_entry_updated_at,
  });
});

test("partnerDirection picks the side holding the other entry", () => {
  expect(partnerDirection(automaticWeighment, 901)).toBe("out");
  expect(partnerDirection(automaticWeighment, 917)).toBe("in");
});

test("weighmentCreator names a manual reading's creator and none for automatic", () => {
  expect(weighmentCreator(manualWeighment, "out")).toEqual({
    id: 10,
    name: "Mina",
    username: "mina",
    role: "manager",
  });
  expect(weighmentCreator(automaticWeighment, "in")).toBeNull();
});
