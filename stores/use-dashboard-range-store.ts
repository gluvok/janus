import { format } from "date-fns";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { browserStorage } from "./browser-storage";

/** Local calendar days as "yyyy-MM-dd". No start day means today. */
export interface DashboardDays {
  from: string | null;
  to: string | null;
}

/** The saved range, plus the local day it was picked on. */
interface SavedDashboardDays extends DashboardDays {
  pickedOn: string | null;
}

interface DashboardRangeStoreState extends SavedDashboardDays {
  setDays: (days: DashboardDays) => void;
}

const TODAY_DAYS: SavedDashboardDays = { from: null, to: null, pickedOn: null };

function localToday(): string {
  return format(new Date(), "yyyy-MM-dd");
}

/**
 * Browsers bring a closed tab's sessionStorage back when it is reopened, so a range picked
 * on an earlier day is dropped: a new day always starts on today.
 */
export function restoreDashboardDays(persisted: unknown, today: string): SavedDashboardDays {
  const saved = persisted as Partial<SavedDashboardDays> | undefined;
  if (!saved || saved.pickedOn !== today) return TODAY_DAYS;
  return { from: saved.from ?? null, to: saved.to ?? null, pickedOn: saved.pickedOn };
}

export const useDashboardRangeStore = create<DashboardRangeStoreState>()(
  persist(
    (set) => ({
      ...TODAY_DAYS,
      setDays: ({ from, to }) => set({ from, to, pickedOn: localToday() }),
    }),
    {
      name: "mesto_dashboard_range",
      // Kept for the rest of this tab only, so a new tab starts on today.
      storage: browserStorage("sessionStorage"),
      partialize: (state) => ({ from: state.from, to: state.to, pickedOn: state.pickedOn }),
      merge: (persisted, current) => ({
        ...current,
        ...restoreDashboardDays(persisted, localToday()),
      }),
      // Loaded by BootingScreen before any page mounts, so the server and first client
      // render agree.
      skipHydration: true,
    },
  ),
);
