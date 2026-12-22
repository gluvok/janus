import { create } from "zustand";

/** Dialogs the sidebar's System links open, keyed by the link's URL. */
export const SYSTEM_DIALOGS = ["#settings", "#guidebook", "#support"] as const;
export type SystemDialog = (typeof SYSTEM_DIALOGS)[number];

function isSystemDialog(url: string): url is SystemDialog {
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

/** Opens the System dialog a nav URL names; any other URL is ignored. */
export function openSystemDialog(url: string): void {
  if (isSystemDialog(url)) useShellDialogStore.getState().setSystemDialog(url);
}
