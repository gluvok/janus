// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import type { Factory } from "@/schemas/factory";
import { factoryStore, useFactoryStore } from "@/stores/use-factory-store";
import { useDashboardRangeStore } from "@/stores/use-dashboard-range-store";
import { useModeStore } from "@/stores/use-mode-store";
import {
  isSystemDialog,
  useShellDialogStore,
  SYSTEM_DIALOGS,
} from "@/stores/use-shell-dialog-store";

const FACTORY: Factory = {
  id: 1,
  name: "Mesto Mill",
  receipt_images_per_row: 2,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
};

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
});

test("the factory hook follows the store, including a clear", () => {
  factoryStore.setState({ factory: null });
  const { result } = renderHook(() => useFactoryStore((state) => state.factory?.name ?? null));
  expect(result.current).toBeNull();

  act(() => factoryStore.getState().setFactory(FACTORY));
  expect(result.current).toBe("Mesto Mill");

  act(() => factoryStore.getState().setFactory(null));
  expect(result.current).toBeNull();
});

test("setting one mode leaves the other entities' modes alone", () => {
  useModeStore.setState({
    modes: {
      dashboard: "automatic",
      entries: "automatic",
      weighments: "automatic",
      changelog: "automatic",
    },
  });

  useModeStore.getState().setMode("entries", "manual");

  expect(useModeStore.getState().modes).toEqual({
    dashboard: "automatic",
    entries: "manual",
    weighments: "automatic",
    changelog: "automatic",
  });
});

test("a saved mode store from before a new entity was added keeps that entity's default", async () => {
  localStorage.setItem(
    "mesto_entity_mode",
    JSON.stringify({ state: { modes: { entries: "manual" } }, version: 0 }),
  );

  await useModeStore.persist.rehydrate();

  const { modes } = useModeStore.getState();
  expect(modes.entries).toBe("manual");
  expect(modes.weighments).toBe("automatic");
  expect(modes.changelog).toBe("automatic");
  expect(modes.dashboard).toBe("automatic");
});

test("a mode change is written to localStorage", () => {
  useModeStore.getState().setMode("weighments", "manual");

  const saved = JSON.parse(localStorage.getItem("mesto_entity_mode") ?? "null");
  expect(saved.state.modes.weighments).toBe("manual");
});

test("picking days stamps them with the local day they were picked", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 11, 9, 30));

  useDashboardRangeStore.getState().setDays({ from: "2026-12-01", to: "2026-12-05" });

  expect(useDashboardRangeStore.getState()).toMatchObject({
    from: "2026-12-01",
    to: "2026-12-05",
    pickedOn: "2026-12-11",
  });
  expect(sessionStorage.getItem("mesto_dashboard_range")).toContain('"pickedOn":"2026-12-11"');
  expect(localStorage.getItem("mesto_dashboard_range")).toBeNull();
});

test("a range saved earlier today is restored on load, one from an earlier day is not", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 11, 9, 30));
  const save = (pickedOn: string) =>
    sessionStorage.setItem(
      "mesto_dashboard_range",
      JSON.stringify({ state: { from: "2026-12-01", to: "2026-12-05", pickedOn }, version: 0 }),
    );

  save("2026-12-11");
  await useDashboardRangeStore.persist.rehydrate();
  expect(useDashboardRangeStore.getState()).toMatchObject({ from: "2026-12-01", to: "2026-12-05" });

  save("2026-12-10");
  await useDashboardRangeStore.persist.rehydrate();
  expect(useDashboardRangeStore.getState()).toMatchObject({ from: null, to: null, pickedOn: null });
});

test("the shell dialog store opens and closes system dialogs and the command menu", () => {
  const store = useShellDialogStore;
  expect(store.getState().systemDialog).toBeNull();
  expect(store.getState().commandOpen).toBe(false);

  store.getState().setSystemDialog("#support");
  store.getState().setCommandOpen(true);
  expect(store.getState().systemDialog).toBe("#support");
  expect(store.getState().commandOpen).toBe(true);

  store.getState().setSystemDialog(null);
  store.getState().setCommandOpen(false);
  expect(store.getState().systemDialog).toBeNull();
  expect(store.getState().commandOpen).toBe(false);
});

test("only the three system links count as system dialogs", () => {
  expect(SYSTEM_DIALOGS.every(isSystemDialog)).toBe(true);
  expect(isSystemDialog("#unknown")).toBe(false);
  expect(isSystemDialog("/users")).toBe(false);
});
