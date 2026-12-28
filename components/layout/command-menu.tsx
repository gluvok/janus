"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { useEventListener } from "usehooks-ts";
import { DialogBoundary } from "@/components/app-shell/dialog-boundary";
import { isCommandMenuShortcut } from "@/lib/platform";
import { useShellDialogStore } from "@/stores/use-shell-dialog-store";

const loadCommandMenuDialog = () => import("./command-menu-dialog");
const CommandMenuDialog = dynamic(() => loadCommandMenuDialog().then((m) => m.CommandMenuDialog), {
  ssr: false,
});

export { CommandMenuTrigger } from "./command-menu-trigger";

/**
 * Jump to a page, open a System dialog, or look a vehicle up in Weighments or Entries.
 * Mounted once in the shell; ⌘ K on a Mac, Ctrl K elsewhere, opens it from any page.
 */
export function CommandMenu() {
  const open = useShellDialogStore((state) => state.commandOpen);
  const setOpen = useShellDialogStore((state) => state.setCommandOpen);
  const [hasOpened, setHasOpened] = React.useState(false);
  const [query, setQuery] = React.useState("");

  if (open && !hasOpened) {
    setHasOpened(true);
  }

  // Every way of closing (including the keyboard shortcut) clears the query.
  const changeOpen = (next: boolean) => {
    setOpen(next);
    if (!next) setQuery("");
  };

  // On window: a document ref can’t be made during the server render.
  useEventListener("keydown", (event) => {
    if (!isCommandMenuShortcut(event)) return;
    event.preventDefault();
    changeOpen(!useShellDialogStore.getState().commandOpen);
  });

  if (!hasOpened && !open) return null;

  // Closing it after a failure brings the menu, and its shortcut, back.
  return (
    <DialogBoundary open={open} onOpenChange={changeOpen}>
      <CommandMenuDialog
        open={open}
        query={query}
        onQueryChange={setQuery}
        onOpenChange={changeOpen}
      />
    </DialogBoundary>
  );
}
