"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEventListener } from "usehooks-ts";
import { DialogBoundary } from "@/components/app-shell/dialog-boundary";
import { isCommandMenuShortcut } from "@/lib/platform";
import { useShellDialogStore } from "@/stores/use-shell-dialog-store";

const loadCommandMenuDialog = () => import("./command-menu-dialog");
const CommandMenuDialog = dynamic(() => loadCommandMenuDialog().then((m) => m.CommandMenuDialog), {
  ssr: false,
});

// Not role="dialog", which popovers have too. A dialog that is animating shut doesn't count.
const OPEN_DIALOG_SELECTOR = '[data-slot="dialog-content"]:not([data-closed])';

/**
 * On Home, ⌘ K / Ctrl K opens the page-jump menu. On table pages, it focuses the header search
 * bar instead of opening a modal.
 */
export function CommandMenu() {
  const pathname = usePathname();
  const isHome = pathname === "/";
  const open = useShellDialogStore((state) => state.commandOpen);
  const setOpen = useShellDialogStore((state) => state.setCommandOpen);
  const [hasOpened, setHasOpened] = React.useState(false);
  const [query, setQuery] = React.useState("");

  const isVisible = isHome && open;
  if (isVisible && !hasOpened) {
    setHasOpened(true);
  }

  // Every way of closing (including the keyboard shortcut) clears the query.
  const changeOpen = (next: boolean) => {
    setOpen(next);
    if (!next) setQuery("");
  };

  // Clear store state if browser history navigates away from Home while open.
  React.useEffect(() => {
    if (!isHome && open) {
      setOpen(false);
      setQuery("");
    }
  }, [isHome, open, setOpen]);

  // On window: a document ref can’t be made during the server render.
  useEventListener("keydown", (event) => {
    if (!isCommandMenuShortcut(event)) return;
    const { commandOpen } = useShellDialogStore.getState();
    // The menu's System items would replace an open dialog without asking about unsaved edits, and
    // the header search is behind it.
    if (!commandOpen && document.querySelector(OPEN_DIALOG_SELECTOR)) {
      event.preventDefault();
      return;
    }
    if (!isHome) {
      const searchInput = document.getElementById("header-search-input");
      if (searchInput instanceof HTMLInputElement) {
        event.preventDefault();
        searchInput.focus();
      }
      return;
    }
    event.preventDefault();
    changeOpen(!commandOpen);
  });

  if (!isHome || (!hasOpened && !isVisible)) return null;

  // Closing it after a failure brings the menu, and its shortcut, back.
  return (
    <DialogBoundary open={isVisible} onOpenChange={changeOpen}>
      <CommandMenuDialog
        open={isVisible}
        query={query}
        onQueryChange={setQuery}
        onOpenChange={changeOpen}
      />
    </DialogBoundary>
  );
}
