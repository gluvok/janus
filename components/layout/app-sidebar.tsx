"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import Image from "next/image";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { NavGroup } from "./nav-group";
import { NavUser } from "./nav-user";
import {
  operationsNavItems,
  auditNavItems,
  managementNavItems,
  systemNavItems,
} from "@/lib/navigation";
import { useUserStore } from "@/stores/use-user-store";
import { isSystemDialog, useShellDialogStore } from "@/stores/use-shell-dialog-store";
import { getInitials } from "@/lib/utils";
import { DialogBoundary } from "@/components/app-shell/dialog-boundary";

// Opened from the sidebar on any page, so they stay out of every page's first load.
const SettingsDialog = dynamic(() =>
  import("@/components/layout/dialogs/settings/settings-dialog").then((m) => m.SettingsDialog),
);
const AccountDialog = dynamic(() =>
  import("@/components/layout/dialogs/account/account-dialog").then((m) => m.AccountDialog),
);
const GuidebookDialog = dynamic(() =>
  import("@/components/guidebook/guidebook-dialog").then((m) => m.GuidebookDialog),
);
const SupportDialog = dynamic(() =>
  import("@/components/layout/dialogs/support-dialog").then((m) => m.SupportDialog),
);

export function AppSidebar() {
  const accountUser = useUserStore((state) => state.user);
  const openDialog = useShellDialogStore((state) => state.systemDialog);
  const setOpenDialog = useShellDialogStore((state) => state.setSystemDialog);
  const [isAccountOpen, setIsAccountOpen] = React.useState(false);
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
        <SidebarFooter>
          {accountUser && (
            <NavUser
              user={{
                name: accountUser.name,
                username: accountUser.username,
                initials: getInitials(accountUser.name),
                role: accountUser.role,
              }}
              onOpenAccount={() => setIsAccountOpen(true)}
            />
          )}
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>

      <DialogBoundary open={openDialog === "#settings"} onOpenChange={closeDialog}>
        <SettingsDialog open={openDialog === "#settings"} onOpenChange={closeDialog} />
      </DialogBoundary>
      <DialogBoundary open={openDialog === "#guidebook"} onOpenChange={closeDialog}>
        <GuidebookDialog open={openDialog === "#guidebook"} onOpenChange={closeDialog} />
      </DialogBoundary>
      <DialogBoundary open={openDialog === "#support"} onOpenChange={closeDialog}>
        <SupportDialog open={openDialog === "#support"} onOpenChange={closeDialog} />
      </DialogBoundary>
      {accountUser && (
        <DialogBoundary open={isAccountOpen} onOpenChange={setIsAccountOpen}>
          <AccountDialog open={isAccountOpen} onOpenChange={setIsAccountOpen} />
        </DialogBoundary>
      )}
    </>
  );
}
