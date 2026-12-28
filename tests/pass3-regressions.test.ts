// @vitest-environment jsdom
import { expect, test, vi } from "vitest";
import { weighmentsList } from "@/lib/api/factory-api/read";
import { type TableQuery } from "@/lib/api/query/filters";
import { applySearch } from "@/lib/api/query/search";
import { NO_PLATE_DETECTED } from "@/lib/schemas/entries";
import { useDataTableStore } from "@/stores/data-table";
import { sampleManualWeighment } from "./validation/fixtures.ts";

vi.mock("@/lib/supabase", () => ({ supabase: {} }));

test("manual factory API weighments select includes creator fields and returns entered_by", () => {
  expect(weighmentsList.select.manual).toContain("in_creator_id");
  expect(weighmentsList.select.manual).toContain("out_creator_id");
  const result = weighmentsList.toPublic(sampleManualWeighment, "manual") as {
    in: { entered_by: { name: string; role: string } | null };
    out: { entered_by: { name: string; role: string } | null };
  };
  expect(result.in.entered_by).toEqual({
    name: sampleManualWeighment.in_creator_name,
    role: sampleManualWeighment.in_creator_role,
  });
  expect(result.out.entered_by).toEqual({
    name: sampleManualWeighment.out_creator_name,
    role: sampleManualWeighment.out_creator_role,
  });
});

test("applySearch matches NO_PLATE_DETECTED across repeated spaces", () => {
  const or = vi.fn().mockReturnThis();
  applySearch({ or } as unknown as TableQuery, "no  plate", {
    searchColumns: ["vehicle_number"],
    plateColumns: ["vehicle_number"],
  });
  expect(or).toHaveBeenCalledWith(
    expect.stringContaining(`vehicle_number.eq.${NO_PLATE_DETECTED}`),
  );
});

test("useDataTableStore skips localStorage writes for transient search and pageIndex changes", () => {
  const setItem = vi.spyOn(Storage.prototype, "setItem");
  useDataTableStore.getState().setTableFilter("pass3_test", "center_id", "2");
  const afterFilter = setItem.mock.calls.length;
  expect(afterFilter).toBe(1);

  useDataTableStore.getState().setTableSearch("pass3_test", "MH12");
  useDataTableStore.getState().setTablePagination("pass3_test", { pageIndex: 2, pageSize: 15 });
  expect(setItem.mock.calls.length).toBe(afterFilter);
});
