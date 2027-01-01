import { expect, test, vi } from "vitest";
import { handleAutomaticPlateCorrection } from "../lib/api/plate-correction.ts";
import type { ApiContext } from "../lib/api/route-handlers.ts";
import { supabase } from "../lib/supabase.ts";

vi.mock("@/lib/supabase", () => ({ supabase: { rpc: vi.fn() } }));

const context = {
  user: { id: 1, role: "admin" },
  factory: { id: 1 },
} as unknown as ApiContext;

const correction = () =>
  new Request("http://localhost/api/entries/automatic", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id: 7, vehicle_number: "KA01AB1234", reason: "Misread plate" }),
  });

// The correction locks the plates and then finds the record changed under it.
test("a record changed by a concurrent request asks the user to retry", async () => {
  vi.mocked(supabase.rpc).mockResolvedValueOnce({
    data: null,
    error: { message: "Record was changed by another request; retry" },
  } as never);

  const promise = handleAutomaticPlateCorrection(correction(), context, "entries");

  await expect(promise).rejects.toMatchObject({
    statusCode: 409,
    message: "This record was changed by someone else. Refresh and try again.",
  });
});

test.each(["entries", "weighments"] as const)(
  "correcting a plate on %s answers with the weighments it formed and split",
  async (target) => {
    const data = { weighment_ids: [12, 13], split_weighment_ids: [7] };
    vi.mocked(supabase.rpc).mockResolvedValueOnce({ data, error: null } as never);

    const response = await handleAutomaticPlateCorrection(correction(), context, target);

    expect(await response.json()).toMatchObject({ data });
  },
);
