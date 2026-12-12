"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import Image from "next/image";
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { NavGroup } from "./nav-group";
import {
  operationsNavItems,
  auditNavItems,
  managementNavItems,
  systemNavItems,
} from "@/lib/navigation";

// Opened from the sidebar on any page, so they stay out of every page's first load.
const SettingsDialog = dynamic(() =>
  import("@/components/layout/dialogs/settings/settings-dialog").then((m) => m.SettingsDialog),
);
const GuidebookDialog = dynamic(() =>
  import("@/components/guidebook/guidebook-dialog").then((m) => m.GuidebookDialog),
);
const SupportDialog = dynamic(() =>
  import("@/components/layout/dialogs/support-dialog").then((m) => m.SupportDialog),
);

const SYSTEM_DIALOGS = ["#settings", "#guidebook", "#support"] as const;
type SystemDialog = (typeof SYSTEM_DIALOGS)[number];

function isSystemDialog(url: string): url is SystemDialog {
  return (SYSTEM_DIALOGS as readonly string[]).includes(url);
}

export function AppSidebar() {
  const [openDialog, setOpenDialog] = React.useState<SystemDialog | null>(null);
  const { isMobile, setOpenMobile } = useSidebar();

  const closeDialog = (open: boolean) => {
    if (!open) setOpenDialog(null);
  };

  return (
    <>
      <Sidebar collapsible="icon">
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                size="lg"
                render={<Link href="/" />}
                onClick={() => {
                  if (isMobile) setOpenMobile(false);
                }}
              >
                <Image
                  src="/logo.png"
                  alt="Mesto Logo"
                  width={32}
                  height={32}
                  className="size-8 object-contain rounded-md shrink-0 dark:bg-[#f4efe4]/90 dark:p-1"
                />
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-semibold">Mesto</span>
                  <span className="truncate text-xs text-current/60">Automations</span>
                </div>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>
        <SidebarContent>
          <NavGroup label="Operations" items={operationsNavItems} />
          <NavGroup label="Audit" items={auditNavItems} />
          <NavGroup label="Management" items={managementNavItems} />
          <NavGroup
            label="System"
            items={systemNavItems}
            onItemClick={(item) => {
              if (isSystemDialog(item.url)) setOpenDialog(item.url);
            }}
            className="mt-auto"
          />
        </SidebarContent>
        <SidebarRail />
      </Sidebar>

      <SettingsDialog open={openDialog === "#settings"} onOpenChange={closeDialog} />
      <GuidebookDialog open={openDialog === "#guidebook"} onOpenChange={closeDialog} />
      <SupportDialog open={openDialog === "#support"} onOpenChange={closeDialog} />
    </>
  );
}
