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
} from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { openSystemDialog } from "@/stores/use-shell-dialog-store";

const PAGE_COLUMNS = [
  { heading: "Operations", items: [homeNavItem, ...operationsNavItems] },
  { heading: "Audit", items: auditNavItems },
  { heading: "Management", items: managementNavItems },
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
  const normalizedQuery = query.trim().toLowerCase();
  const hasVisiblePage = PAGE_COLUMNS.some((col) =>
    col.items.some((item) => item.title.toLowerCase().includes(normalizedQuery)),
  );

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
      className="sm:max-w-xl"
    >
      <Command>
        <CommandInput placeholder="Search pages…" value={query} onValueChange={onQueryChange} />
        <CommandList className="max-h-96">
          <CommandEmpty>Nothing matches.</CommandEmpty>
          <div className="flex flex-col sm:flex-row">
            {PAGE_COLUMNS.map((group) => (
              <CommandGroup
                key={group.heading}
                heading={group.heading}
                className="min-w-0 sm:flex-1"
              >
                {group.items.map((item) => (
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
            ))}
          </div>
          <CommandGroup
            heading="System"
            className={cn(
              "**:[[cmdk-group-items]]:grid **:[[cmdk-group-items]]:grid-cols-1 **:[[cmdk-group-items]]:gap-0.5 sm:**:[[cmdk-group-items]]:grid-cols-3",
              hasVisiblePage && "border-t border-border/50",
            )}
          >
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
