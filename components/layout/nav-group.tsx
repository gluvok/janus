"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "@/lib/utils";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { type NavItem } from "@/lib/navigation";
import { openSystemDialog } from "@/stores/use-shell-dialog-store";
import { useCloseMobileSidebar } from "./use-close-mobile-sidebar";

interface NavGroupProps {
  label: string;
  items: NavItem[];
  className?: string;
  onPreloadItem?: (url: string) => void;
}

export function NavGroup({ label, items, className, onPreloadItem }: NavGroupProps) {
  const pathname = usePathname();
  const closeMobileSidebar = useCloseMobileSidebar();

  return (
    <SidebarGroup className={className}>
      {/* Collapsed, the label fades and slides up over the item above it; let clicks through. */}
      <SidebarGroupLabel className="group-data-[collapsible=icon]:pointer-events-none">
        {label}
      </SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          {items.map((item) => {
            const isAction = item.url.startsWith("#");
            const isActive =
              !isAction && (pathname === item.url || pathname.startsWith(`${item.url}/`));
            return (
              <SidebarMenuItem key={item.title}>
                <SidebarMenuButton
                  onClick={() => {
                    closeMobileSidebar();
                    if (isAction) openSystemDialog(item.url);
                  }}
                  onPointerEnter={onPreloadItem ? () => onPreloadItem(item.url) : undefined}
                  onFocus={onPreloadItem ? () => onPreloadItem(item.url) : undefined}
                  {...(!isAction && {
                    render: <Link href={item.url} aria-current={isActive ? "page" : undefined} />,
                  })}
                  isActive={isActive}
                  tooltip={item.title}
                  className={cn(
                    isActive &&
                      "bg-primary/10 text-primary font-semibold hover:bg-primary/15 hover:text-primary dark:bg-primary/15 dark:text-primary dark:hover:bg-primary/20 [&>svg]:text-primary",
                  )}
                >
                  <HugeiconsIcon icon={item.icon} aria-hidden="true" />
                  <span>{item.title}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          })}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}
