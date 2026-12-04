import { create } from "zustand";
import { persist } from "zustand/middleware";
import { browserStorage } from "./browser-storage";
import type { OperationalMode } from "@/lib/rbac";

export type EntityMode = OperationalMode;
export type ModeEntity = "dashboard" | "entries" | "weighments" | "changelog";

interface ModeStoreState {
  modes: Record<ModeEntity, EntityMode>;
  setMode: (entity: ModeEntity, mode: EntityMode) => void;
}

export const useModeStore = create<ModeStoreState>()(
  persist(
    (set) => ({
      modes: {
        dashboard: "automatic",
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
      // localStorage hydrates synchronously when the store is created in the browser. Readers
      // render inside <BrowserOnly>, so the server's defaults never reach the page.
      storage: browserStorage(),
      partialize: (state) => ({ modes: state.modes }),
      // Deep-merge so a mode key added later keeps its default for already-persisted stores.
      merge: (persisted, current) => ({
        ...current,
        modes: { ...current.modes, ...(persisted as Partial<ModeStoreState> | undefined)?.modes },
      }),
    },
  ),
);
