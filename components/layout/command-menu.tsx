"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useEventListener } from "usehooks-ts";
import { HugeiconsIcon } from "@hugeicons/react";
import { Search01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { DialogBoundary } from "@/components/app-shell/dialog-boundary";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { CommandShortcutKbd } from "@/components/layout/command-shortcut";
import { isCommandMenuShortcut } from "@/lib/platform";
import {
  auditNavItems,
  homeNavItem,
  managementNavItems,
  operationsNavItems,
  systemNavItems,
  type NavItem,
} from "@/lib/navigation";
import { useDataTableStore } from "@/stores/data-table";
import { useModeStore } from "@/stores/use-mode-store";
import { openSystemDialog, useShellDialogStore } from "@/stores/use-shell-dialog-store";

const PAGES: NavItem[] = [
  homeNavItem,
  ...operationsNavItems,
  ...auditNavItems,
  ...managementNavItems,
];

/** Tables a vehicle number can be looked up in: the Operations pages. */
const VEHICLE_TABLES = [
  { entity: "weighments", title: "Weighments", icon: operationsNavItems[0].icon },
  { entity: "entries", title: "Entries", icon: operationsNavItems[1].icon },
] as const;

/** Opens the command menu; Home shows it where table pages show their search. */
export function CommandMenuTrigger() {
  const setOpen = useShellDialogStore((state) => state.setCommandOpen);
  return (
    <Button
      variant="outline"
      onClick={() => setOpen(true)}
      className="h-8 w-full justify-start gap-2 px-2.5 font-normal text-muted-foreground"
    >
      <HugeiconsIcon icon={Search01Icon} className="size-3.5" aria-hidden="true" />
      <span className="truncate">Search pages or a vehicle…</span>
      <CommandShortcutKbd className="ml-auto" />
    </Button>
  );
}

/**
 * Jump to a page, open a System dialog, or look a vehicle up in Weighments or Entries.
 * Mounted once in the shell; ⌘K on a Mac, Ctrl+K elsewhere, opens it from any page.
 */
export function CommandMenu() {
  const open = useShellDialogStore((state) => state.commandOpen);
  const setOpen = useShellDialogStore((state) => state.setCommandOpen);
  // Closing it after a failure brings the menu, and its shortcut, back.
  return (
    <DialogBoundary open={open} onOpenChange={setOpen}>
      <CommandMenuDialog />
    </DialogBoundary>
  );
}

function CommandMenuDialog() {
  const router = useRouter();
  const open = useShellDialogStore((state) => state.commandOpen);
  const setOpen = useShellDialogStore((state) => state.setCommandOpen);
  const setTableSearch = useDataTableStore((state) => state.setTableSearch);
  const [query, setQuery] = React.useState("");

  // Every way of closing clears the query, so the menu always reopens empty.
  const changeOpen = (next: boolean) => {
    setOpen(next);
    if (!next) setQuery("");
  };

  // On window: a document ref can't be made during the server render.
  useEventListener("keydown", (event) => {
    if (!isCommandMenuShortcut(event)) return;
    event.preventDefault();
    changeOpen(!useShellDialogStore.getState().commandOpen);
  });

  const run = (action: () => void) => {
    changeOpen(false);
    action();
  };

  const vehicle = query.trim();

  return (
    <CommandDialog
      open={open}
      onOpenChange={changeOpen}
      title="Search"
      description="Go to a page, open settings, or look up a vehicle number."
    >
      <Command>
        <CommandInput
          placeholder="Search pages or a vehicle number…"
          value={query}
          onValueChange={setQuery}
        />
        <CommandList>
          {/* With text typed, the vehicle lookups always show, so there is never nothing. */}
          {!vehicle && <CommandEmpty>Nothing matches.</CommandEmpty>}
          <CommandGroup heading="Pages">
            {PAGES.map((item) => (
              <CommandItem
                key={item.url}
                value={item.title}
                onSelect={() => run(() => router.push(item.url))}
              >
                <HugeiconsIcon icon={item.icon} aria-hidden="true" />
                <span>{item.title}</span>
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandGroup heading="System">
            {systemNavItems.map((item) => (
              <CommandItem
                key={item.url}
                value={item.title}
                onSelect={() => run(() => openSystemDialog(item.url))}
              >
                <HugeiconsIcon icon={item.icon} aria-hidden="true" />
                <span>{item.title}</span>
              </CommandItem>
            ))}
          </CommandGroup>
          {vehicle && (
            <>
              <CommandSeparator />
              {/* Always shown while typing, last so a page or setting that matches is picked first. */}
              <CommandGroup heading="Vehicle" forceMount>
                {VEHICLE_TABLES.map(({ entity, title, icon }) => (
                  <CommandItem
                    key={entity}
                    forceMount
                    value={`vehicle ${entity}`}
                    onSelect={() =>
                      run(() => {
                        setTableSearch(
                          `${useModeStore.getState().modes[entity]}_${entity}`,
                          vehicle,
                        );
                        router.push(`/${entity}`);
                      })
                    }
                  >
                    <HugeiconsIcon icon={icon} aria-hidden="true" />
                    <span className="truncate">
                      Search {title.toLowerCase()} for “{vehicle}”
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          )}
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
