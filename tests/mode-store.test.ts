import { expect, test } from "vitest";
import { sanitizePersistedModes, useModeStore } from "@/stores/use-mode-store";

test("saved modes are checked one by one, and version 0 is kept", () => {
  const rawModes = {
    modes: { dashboard: "manual", entries: "bogus", weighments: "manual", changes: 42 },
  };
  expect(sanitizePersistedModes(rawModes)).toEqual({
    modes: {
      dashboard: "manual",
      entries: "automatic",
      weighments: "manual",
      changes: "automatic",
    },
  });
  const modeOptions = useModeStore.persist.getOptions();
  const restoreModes = (version: number) =>
    modeOptions.merge?.(modeOptions.migrate?.(rawModes, version), useModeStore.getState()).modes;
  expect(restoreModes(0)).toEqual(sanitizePersistedModes(rawModes).modes);
  expect(restoreModes(2)).toEqual(sanitizePersistedModes({}).modes);
});
