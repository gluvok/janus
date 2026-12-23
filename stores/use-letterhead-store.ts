import { create } from "zustand";
import { persist } from "zustand/middleware";
import { letterheadSchema, type Letterhead } from "@/lib/schemas/letters";
import { browserStorage } from "./browser-storage";

interface LetterheadStoreState {
  /** Null until the details are filled in on this browser. */
  letterhead: Letterhead | null;
  setLetterhead: (letterhead: Letterhead) => void;
}

/** Drops saved details that no longer fit the schema, so the form asks for them again. */
export function restoreLetterhead(persisted: unknown): Letterhead | null {
  const saved = persisted as Partial<LetterheadStoreState> | undefined;
  return letterheadSchema.safeParse(saved?.letterhead).data ?? null;
}

/** Only the admin panel uses it, which renders in the browser alone, so it loads on import. */
export const useLetterheadStore = create<LetterheadStoreState>()(
  persist(
    (set) => ({
      letterhead: null,
      setLetterhead: (letterhead) => set({ letterhead }),
    }),
    {
      name: "mesto_letterhead",
      storage: browserStorage(),
      partialize: ({ letterhead }) => ({ letterhead }),
      merge: (persisted, current) => ({ ...current, letterhead: restoreLetterhead(persisted) }),
    },
  ),
);
