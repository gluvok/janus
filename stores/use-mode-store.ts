import * as z from "zod";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { isPlainObject } from "@/lib/is-plain-object";
import { OPERATIONAL_MODES, type ModeEntity, type OperationalMode } from "@/lib/rbac";
import { browserStorage, keepVersionZero } from "./browser-storage";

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

const modeSchema = z.enum(OPERATIONAL_MODES);

export function sanitizePersistedModes(persisted: unknown): {
  modes: Record<ModeEntity, OperationalMode>;
} {
  const modes = { ...DEFAULT_MODES };
  if (!isPlainObject(persisted) || !isPlainObject(persisted.modes)) return { modes };
  for (const entity of Object.keys(DEFAULT_MODES) as ModeEntity[]) {
    const parsed = modeSchema.safeParse(persisted.modes[entity]);
    if (parsed.success) modes[entity] = parsed.data;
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
      migrate: keepVersionZero<Pick<ModeStoreState, "modes">>,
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
