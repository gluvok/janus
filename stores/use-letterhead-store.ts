import * as z from "zod";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { letterheadSchema, type Letterhead } from "@/lib/schemas/letters";
import { browserStorage } from "./browser-storage";

interface LetterheadStoreState {
  /** Null until the details are filled in on this browser. */
  letterhead: Letterhead | null;
  setLetterhead: (letterhead: Letterhead) => void;
}

const persistedLetterheadSchema = z.object({ letterhead: letterheadSchema.nullable() });

/** Drops saved details that no longer fit the schema, so the form asks for them again. */
export function restoreLetterhead(persisted: unknown): Letterhead | null {
  const parsed = persistedLetterheadSchema.safeParse(persisted);
  return parsed.success ? parsed.data.letterhead : null;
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
      version: 1,
      storage: browserStorage(),
      partialize: ({ letterhead }) => ({ letterhead }),
      migrate: (persisted, version) => ({
        letterhead: version === 0 ? restoreLetterhead(persisted) : null,
      }),
      merge: (persisted, current) => ({ ...current, letterhead: restoreLetterhead(persisted) }),
    },
  ),
);
