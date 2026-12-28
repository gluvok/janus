"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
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
import { openSystemDialog } from "@/stores/use-shell-dialog-store";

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

export function CommandMenuDialog({
  open,
  query,
  onQueryChange,
  onOpenChange,
}: {
  open: boolean;
  query: string;
  onQueryChange: (query: string) => void;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const setTableSearch = useDataTableStore((state) => state.setTableSearch);

  const run = (action: () => void) => {
    onOpenChange(false);
    action();
  };

  const vehicle = query.trim();

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Search"
      description="Go to a page, open settings, or look up a vehicle number."
    >
      <Command>
        <CommandInput
          placeholder="Search pages or a vehicle number…"
          value={query}
          onValueChange={onQueryChange}
        />
        <CommandList>
          {/* With text typed, the vehicle lookups always show, so there is never nothing. */}
          {vehicle ? null : <CommandEmpty>Nothing matches.</CommandEmpty>}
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
          {vehicle ? (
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
          ) : null}
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
