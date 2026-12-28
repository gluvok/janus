"use client";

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
} from "@/components/ui/command";
import {
  auditNavItems,
  homeNavItem,
  managementNavItems,
  operationsNavItems,
  systemNavItems,
  type NavItem,
} from "@/lib/navigation";
import { openSystemDialog } from "@/stores/use-shell-dialog-store";

const PAGES: NavItem[] = [
  homeNavItem,
  ...operationsNavItems,
  ...auditNavItems,
  ...managementNavItems,
];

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

  const run = (action: () => void) => {
    onOpenChange(false);
    action();
  };

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Search"
      description="Go to a page or open settings."
    >
      <Command>
        <CommandInput placeholder="Search pages…" value={query} onValueChange={onQueryChange} />
        <CommandList>
          <CommandEmpty>Nothing matches.</CommandEmpty>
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
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
