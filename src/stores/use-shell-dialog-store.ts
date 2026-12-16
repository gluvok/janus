import { create } from "zustand";

/** Dialogs the sidebar's System links open, keyed by the link's URL. */
export const SYSTEM_DIALOGS = ["#settings", "#guidebook", "#support"] as const;
export type SystemDialog = (typeof SYSTEM_DIALOGS)[number];

export function isSystemDialog(url: string): url is SystemDialog {
  return (SYSTEM_DIALOGS as readonly string[]).includes(url);
}

interface ShellDialogState {
  systemDialog: SystemDialog | null;
  setSystemDialog: (dialog: SystemDialog | null) => void;
  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
}

// Shared so the command menu can open what the sidebar opens; not saved between visits.
export const useShellDialogStore = create<ShellDialogState>()((set) => ({
  systemDialog: null,
  setSystemDialog: (systemDialog) => set({ systemDialog }),
  commandOpen: false,
  setCommandOpen: (commandOpen) => set({ commandOpen }),
}));
