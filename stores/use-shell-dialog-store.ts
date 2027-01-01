import { create } from "zustand";

/** Dialogs the sidebar's System links open, keyed by the link's URL. */
export const SYSTEM_DIALOGS = ["#settings", "#guidebook", "#support"] as const;
export type SystemDialog = (typeof SYSTEM_DIALOGS)[number];

const SYSTEM_DIALOG_SET = new Set<string>(SYSTEM_DIALOGS);

export function isSystemDialog(url: string): url is SystemDialog {
  return SYSTEM_DIALOG_SET.has(url);
}

interface ShellDialogState {
  /** The dialog on screen. Every opening is a new object, so a late close can tell it from its own. */
  systemDialog: { url: SystemDialog } | null;
  /** Dialogs opened at least once in this tab, kept mounted afterward so exit animations run. */
  openedSystemDialogs: Partial<Record<SystemDialog, true>>;
  setSystemDialog: (dialog: { url: SystemDialog } | null) => void;
  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
}

// Shared so the command menu can open what the sidebar opens; not saved between visits.
export const useShellDialogStore = create<ShellDialogState>()((set) => ({
  systemDialog: null,
  openedSystemDialogs: {},
  setSystemDialog: (systemDialog) =>
    set((state) => ({
      systemDialog,
      openedSystemDialogs:
        systemDialog && !state.openedSystemDialogs[systemDialog.url]
          ? { ...state.openedSystemDialogs, [systemDialog.url]: true }
          : state.openedSystemDialogs,
    })),
  commandOpen: false,
  setCommandOpen: (commandOpen) => set({ commandOpen }),
}));

/** Opens the System dialog a nav URL names; any other URL, or the one already open, is ignored. */
export function openSystemDialog(url: string): void {
  const { systemDialog, setSystemDialog } = useShellDialogStore.getState();
  if (isSystemDialog(url) && url !== systemDialog?.url) setSystemDialog({ url });
}
