import { expect, test } from "vitest";
import { toPublicEntry, toPublicWeighment } from "../lib/api/factory-api/serialize.ts";
import { manualWeighmentSchema } from "../lib/schemas/weighments/index.ts";
import {
  automaticEntry,
  automaticWeighment,
  change,
  manualWeighment,
  unpairedManualEntry,
} from "./helpers/factory-api-records.ts";

const HIDDEN_KEYS =
  /"(factory_id|creator_id|creator_username|actor_id|actor_username|in_creator_username|in_entry_updated_at|linked_entry)"/;

const reading = (
  id: number,
  time: string,
  weight: number,
  center: [number, string],
  image: string,
) => ({
  id,
  time,
  weight,
  center: { id: center[0], name: center[1] },
  images: [image],
  entered_by: null,
});

const weighmentBody = {
  id: 412,
  mode: "automatic",
  type: "inbound",
  vehicle_number: "OD02AB1234",
  gross: 18450,
  tare: 7210,
  net: 11240,
  in: reading(901, "2026-12-14T04:12:09+00:00", 18450, [3, "North Gate"], "https://img/in.jpg"),
  out: reading(917, "2026-12-14T05:40:51+00:00", 7210, [4, "South Gate"], "https://img/out.jpg"),
};

test("a weighment is nested by side and drops internal fields", () => {
  const record = toPublicWeighment(automaticWeighment, "automatic");
  expect(record).toEqual({
    ...weighmentBody,
    changes: [
      {
        action: "plate_correction",
        entry_id: 901,
        weighment_id: 412,
        new_weighment_id: 412,
        entry_type: "in",
        old_vehicle_number: "OD02AB1284",
        new_vehicle_number: "OD02AB1234",
        reason: "Camera misread the plate",
        actor: { name: "Asha", role: "manager" },
        created_at: "2026-12-14T06:01:00+00:00",
      },
    ],
    created_at: "2026-12-14T05:40:51+00:00",
    updated_at: "2026-12-14T06:01:00+00:00",
  });
  expect(JSON.stringify(record)).not.toMatch(HIDDEN_KEYS);
});

test("a split weighment keeps its type and its changes say where each entry went", () => {
  const record = toPublicWeighment(
    {
      ...automaticWeighment,
      type: "split",
      vehicle_number: "OD02AB1284",
      changes: [
        {
          ...change,
          weighment_id: 412,
          new_weighment_id: 430,
          old_vehicle_number: "OD02AB1234",
          new_vehicle_number: "OD02AB9999",
        },
        {
          ...change,
          id: 2,
          entry_id: 917,
          action: "split",
          entry_type: "out",
          weighment_id: 412,
          new_weighment_id: null,
          old_vehicle_number: null,
          new_vehicle_number: null,
        },
      ],
    },
    "automatic",
  );
  expect(record.type).toBe("split");
  expect(record.vehicle_number).toBe("OD02AB1284");
  expect(record.changes.map((c) => [c.action, c.weighment_id, c.new_weighment_id])).toEqual([
    ["plate_correction", 412, 430],
    ["split", 412, null],
  ]);
  expect(record.changes[1]).toMatchObject({
    entry_id: 917,
    entry_type: "out",
    old_vehicle_number: null,
    new_vehicle_number: null,
  });
  expect(JSON.stringify(record)).not.toMatch(HIDDEN_KEYS);
});

test("a manual weighment says who entered each side", () => {
  const record = toPublicWeighment(manualWeighment, "manual");
  expect(record.in.entered_by).toEqual({ name: "Ravi Kumar", role: "operator" });
  expect(record.out.entered_by).toEqual({ name: "Mina", role: "manager" });
  expect(JSON.stringify(record)).not.toMatch(HIDDEN_KEYS);
});

test("an entry carries its weighment in the same shape as the weighments list, without history", () => {
  const record = toPublicEntry(automaticEntry, "automatic");
  expect(record).toEqual({
    id: 917,
    mode: "automatic",
    type: "out",
    vehicle_number: "OD02AB1234",
    weight: 7210,
    center: { id: 4, name: "South Gate" },
    images: ["https://img/out.jpg"],
    entered_by: null,
    weighment: {
      ...weighmentBody,
      created_at: "2026-12-14T05:40:51+00:00",
      updated_at: "2026-12-14T06:01:00+00:00",
    },
    changes: [],
    created_at: "2026-12-14T05:40:51+00:00",
    updated_at: "2026-12-14T05:40:51+00:00",
  });
  expect(JSON.stringify(record)).not.toMatch(HIDDEN_KEYS);
});

test("an unpaired manual entry has no weighment and says who entered it", () => {
  const record = toPublicEntry(unpairedManualEntry, "manual");
  expect(record.weighment).toBeNull();
  expect(record.entered_by).toEqual({ name: "Ravi Kumar", role: "operator" });
  expect(JSON.stringify(record)).not.toMatch(HIDDEN_KEYS);
});

test("the manual weighment fixture is a row the manual view can return", () => {
  expect(manualWeighmentSchema.safeParse(manualWeighment).success).toBe(true);
});
