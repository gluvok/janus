import { expect, test } from "vitest";
import {
  batchReceiptFileName,
  receiptFileName,
} from "../components/weighment-receipt/pdf/file-names.ts";
import { parsePrintableRecord } from "../components/weighment-receipt/pdf/load-records.ts";

const at = new Date(2026, 11, 15, 10, 48, 31);

test("a slip's file name carries its id, plate and local time to the minute", () => {
  expect(receiptFileName("weighment", { id: 412, vehicle_number: "OD02AB1234" }, at)).toBe(
    "weighment-412-OD02AB1234-2026-12-15T10-48.pdf",
  );
  expect(receiptFileName("entry", { id: 7, vehicle_number: "KA01AB1234" }, at)).toBe(
    "entry-7-KA01AB1234-2026-12-15T10-48.pdf",
  );
});

test("a plate is reduced to characters every filesystem accepts", () => {
  expect(receiptFileName("weighment", { id: 9, vehicle_number: " OD 02 / AB:1234 " }, at)).toBe(
    "weighment-9-OD02-AB-1234-2026-12-15T10-48.pdf",
  );
});

test("a batch names its id range and count, and a batch of one is named like a single slip", () => {
  const records = [
    { id: 430, vehicle_number: "A1" },
    { id: 412, vehicle_number: "B2" },
    { id: 415, vehicle_number: "C3" },
  ];
  expect(batchReceiptFileName("weighment", records, at)).toBe(
    "weighments-412-to-430-3-slips-2026-12-15T10-48.pdf",
  );
  expect(batchReceiptFileName("entry", records, at)).toBe(
    "entries-412-to-430-3-slips-2026-12-15T10-48.pdf",
  );
  expect(batchReceiptFileName("weighment", [records[1]], at)).toBe(
    "weighment-412-B2-2026-12-15T10-48.pdf",
  );
});

test("slips can't be downloaded for void or split weighments", () => {
  const parse = (raw: unknown) => raw as { type: string };
  expect(parsePrintableRecord({ type: "inbound" }, parse, "weighment", 1)).toEqual({
    type: "inbound",
  });
  expect(() => parsePrintableRecord({ type: "split" }, parse, "weighment", 2)).toThrow(
    "Cannot download the slip for split weighment #2.",
  );
  expect(() => parsePrintableRecord({ type: "void" }, parse, "weighment", 3)).toThrow(
    "Cannot download the slip for voided weighment #3.",
  );
});
