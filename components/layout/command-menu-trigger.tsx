"use client";

import { HugeiconsIcon } from "@hugeicons/react";
import { Search01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { CommandShortcutKbd } from "@/components/layout/command-shortcut";
import { useShellDialogStore } from "@/stores/use-shell-dialog-store";

const preload = () => void import("./command-menu-dialog");

/** Opens the command menu; Home shows it where table pages show their search. */
export function CommandMenuTrigger() {
  const setOpen = useShellDialogStore((state) => state.setCommandOpen);
  return (
    <Button
      variant="outline"
      onClick={() => setOpen(true)}
      onPointerEnter={preload}
      onFocus={preload}
      className="h-8 w-full justify-start gap-2 px-2.5 font-normal text-muted-foreground"
    >
      <HugeiconsIcon icon={Search01Icon} className="size-3.5" aria-hidden="true" />
      <span className="truncate">Search pages or a vehicle…</span>
      <CommandShortcutKbd className="ml-auto" />
    </Button>
  );
}
