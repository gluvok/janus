import * as z from "zod";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { browserStorage } from "./browser-storage";

/** Local calendar days as "yyyy-MM-dd". No start day means today. */
interface DashboardDays {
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

const savedDashboardDaysSchema = z
  .object({
    from: z.iso.date().nullable().default(null),
    to: z.iso.date().nullable().default(null),
    pickedOn: z.iso.date().nullable().default(null),
  })
  .refine((d) => !d.from || !d.to || d.from <= d.to);

function localToday(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/**
 * Browsers bring a closed tab's sessionStorage back when it is reopened, so a range picked
 * on an earlier day is dropped: a new day always starts on today.
 */
export function restoreDashboardDays(persisted: unknown, today: string): SavedDashboardDays {
  const parsed = savedDashboardDaysSchema.safeParse(persisted);
  if (!parsed.success || parsed.data.pickedOn !== today) return TODAY_DAYS;
  return parsed.data;
}

export const useDashboardRangeStore = create<DashboardRangeStoreState>()(
  persist(
    (set) => ({
      ...TODAY_DAYS,
      setDays: ({ from, to }) => set({ from, to, pickedOn: localToday() }),
    }),
    {
      name: "mesto_dashboard_range",
      version: 1,
      // Kept for the rest of this tab only, so a new tab starts on today.
      storage: browserStorage("sessionStorage"),
      partialize: (state) => ({ from: state.from, to: state.to, pickedOn: state.pickedOn }),
      migrate: (persisted, version) =>
        version === 0 ? restoreDashboardDays(persisted, localToday()) : TODAY_DAYS,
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
