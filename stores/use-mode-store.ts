import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { OperationalMode } from "@/lib/rbac";

export type EntityMode = OperationalMode;
export type ModeEntity = "entries" | "weighments" | "changelog";

interface ModeStoreState {
  modes: Record<ModeEntity, EntityMode>;
  setMode: (entity: ModeEntity, mode: EntityMode) => void;
}

export const useModeStore = create<ModeStoreState>()(
  persist(
    (set) => ({
      modes: {
        entries: "automatic",
        weighments: "automatic",
        changelog: "automatic",
      },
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
      storage: createJSONStorage(() =>
        typeof window !== "undefined"
          ? window.localStorage
          : {
              getItem: () => null,
              setItem: () => {},
              removeItem: () => {},
            },
      ),
      partialize: (state) => ({ modes: state.modes }),
      // Loaded by BootingScreen before any page mounts, so the server and first client
      // render agree.
      skipHydration: true,
      // Deep-merge so a mode key added later keeps its default for already-persisted stores.
      merge: (persisted, current) => ({
        ...current,
        modes: { ...current.modes, ...(persisted as Partial<ModeStoreState> | undefined)?.modes },
      }),
    },
  ),
);
