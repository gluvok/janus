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
import { operationsNavItems, managementNavItems, systemNavItems } from "@/lib/navigation";
import { useUserStore } from "@/stores/use-user-store";
import { getInitials } from "@/lib/utils";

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

const SYSTEM_DIALOGS = ["#settings", "#guidebook", "#support"] as const;
type SystemDialog = (typeof SYSTEM_DIALOGS)[number];

function isSystemDialog(url: string): url is SystemDialog {
  return (SYSTEM_DIALOGS as readonly string[]).includes(url);
}

/** The signed-in user's menu and account dialog. Reads the session, so it sits behind Suspense. */
function SidebarAccount() {
  const accountUser = useUserStore((state) => state.user);
  const [isAccountOpen, setIsAccountOpen] = React.useState(false);

  if (!accountUser) return null;

  return (
    <>
      <NavUser
        user={{
          name: accountUser.name,
          username: accountUser.username,
          initials: getInitials(accountUser.name),
          role: accountUser.role,
        }}
        onOpenAccount={() => setIsAccountOpen(true)}
      />
      <AccountDialog open={isAccountOpen} onOpenChange={setIsAccountOpen} user={accountUser} />
    </>
  );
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
          {/* Same height as the user menu, so the sidebar doesn't shift when it streams in. */}
          <React.Suspense fallback={<div className="h-12" />}>
            <SidebarAccount />
          </React.Suspense>
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>

      {/* Their own boundary: a suspending dialog must not take the sidebar with it. */}
      <React.Suspense fallback={null}>
        <SettingsDialog open={openDialog === "#settings"} onOpenChange={closeDialog} />
        <GuidebookDialog open={openDialog === "#guidebook"} onOpenChange={closeDialog} />
        <SupportDialog open={openDialog === "#support"} onOpenChange={closeDialog} />
      </React.Suspense>
    </>
  );
}
