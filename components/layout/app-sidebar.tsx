"use client";

import * as React from "react";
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
import { NavUser, type UserProps } from "./nav-user";
import { SettingsDialog } from "@/components/settings-dialog";
import { AccountDialog } from "@/components/account-dialog";
import { GuidebookDialog } from "@/components/guidebook-dialog";
import { SupportDialog } from "@/components/support-dialog";
import { operationsNavItems, managementNavItems, systemNavItems } from "@/lib/navigation";
import { useUserStore } from "@/stores/use-user-store";
import { canAccessRoute } from "@/lib/rbac";

const SYSTEM_DIALOGS = ["#settings", "#guidebook", "#support"] as const;
type SystemDialog = (typeof SYSTEM_DIALOGS)[number];

function isSystemDialog(url: string): url is SystemDialog {
  return (SYSTEM_DIALOGS as readonly string[]).includes(url);
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || "OP";
}

export function AppSidebar() {
  const accountUser = useUserStore((state) => state.user);
  const setAccountUser = useUserStore((state) => state.setUser);
  const [openDialog, setOpenDialog] = React.useState<SystemDialog | null>(null);
  const [isAccountOpen, setIsAccountOpen] = React.useState(false);
  const { isMobile, setOpenMobile } = useSidebar();

  const closeDialog = (open: boolean) => {
    if (!open) setOpenDialog(null);
  };

  const userProps: UserProps | null = React.useMemo(() => {
    if (!accountUser) return null;
    return {
      name: accountUser.name,
      username: accountUser.username,
      initials: getInitials(accountUser.name),
    };
  }, [accountUser]);

  const visibleManagementItems = React.useMemo(() => {
    const role = accountUser?.role;
    return managementNavItems.filter((item) => canAccessRoute(role, item.url));
  }, [accountUser?.role]);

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
          {visibleManagementItems.length > 0 && (
            <NavGroup label="Management" items={visibleManagementItems} />
          )}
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
          {accountUser && userProps && (
            <NavUser user={userProps} onOpenAccount={() => setIsAccountOpen(true)} />
          )}
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>

      <SettingsDialog open={openDialog === "#settings"} onOpenChange={closeDialog} />
      <GuidebookDialog open={openDialog === "#guidebook"} onOpenChange={closeDialog} />
      <SupportDialog open={openDialog === "#support"} onOpenChange={closeDialog} />
      {accountUser && (
        <AccountDialog
          open={isAccountOpen}
          onOpenChange={setIsAccountOpen}
          user={accountUser}
          onUserUpdated={setAccountUser}
        />
      )}
    </>
  );
}
