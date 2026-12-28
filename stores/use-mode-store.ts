import * as z from "zod";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { OPERATIONAL_MODES, type OperationalMode } from "@/lib/rbac";
import { browserStorage } from "./browser-storage";

export type ModeEntity = "dashboard" | "entries" | "weighments" | "changes";

interface ModeStoreState {
  modes: Record<ModeEntity, OperationalMode>;
  setMode: (entity: ModeEntity, mode: OperationalMode) => void;
}

const DEFAULT_MODES: Record<ModeEntity, OperationalMode> = {
  dashboard: "automatic",
  entries: "automatic",
  weighments: "automatic",
  changes: "automatic",
};

const MODE_ENTITIES: readonly ModeEntity[] = ["dashboard", "entries", "weighments", "changes"];
const modeSchema = z.enum(OPERATIONAL_MODES);

export function sanitizePersistedModes(persisted: unknown): {
  modes: Record<ModeEntity, OperationalMode>;
} {
  const modes = { ...DEFAULT_MODES };
  if (persisted !== null && typeof persisted === "object" && !Array.isArray(persisted)) {
    const rawModes = (persisted as Record<string, unknown>).modes;
    if (rawModes !== null && typeof rawModes === "object" && !Array.isArray(rawModes)) {
      for (const entity of MODE_ENTITIES) {
        const parsed = modeSchema.safeParse((rawModes as Record<string, unknown>)[entity]);
        if (parsed.success) modes[entity] = parsed.data;
      }
    }
  }
  return { modes };
}

export const useModeStore = create<ModeStoreState>()(
  persist(
    (set) => ({
      modes: { ...DEFAULT_MODES },
      setMode: (entity, mode) =>
        set((state) => ({
          modes: {
            ...state.modes,
            [entity]: mode,
          },
        })),
    }),
    {
      name: "mesto_entity_mode",
      version: 1,
      storage: browserStorage(),
      partialize: (state) => ({ modes: state.modes }),
      migrate: (persisted, version) =>
        version === 0 ? sanitizePersistedModes(persisted) : { modes: { ...DEFAULT_MODES } },
      // Loaded by BootingScreen before any page mounts, so the server and first client
      // render agree.
      skipHydration: true,
      // Validate each key individually so one corrupt or missing entry falls back to its default.
      merge: (persisted, current) => ({
        ...current,
        ...sanitizePersistedModes(persisted),
      }),
    },
  ),
);
