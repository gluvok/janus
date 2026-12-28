"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { NavGroup } from "./nav-group";
import { NavUser } from "./nav-user";
import { useCloseMobileSidebar } from "./use-close-mobile-sidebar";
import {
  operationsNavItems,
  auditNavItems,
  managementNavItems,
  systemNavItems,
} from "@/lib/navigation";
import { useUserStore } from "@/stores/use-user-store";
import {
  SYSTEM_DIALOGS,
  useShellDialogStore,
  type SystemDialog,
} from "@/stores/use-shell-dialog-store";
import { BrandLogo } from "@/components/app-shell/brand-logo";
import { DialogBoundary } from "@/components/app-shell/dialog-boundary";

// Opened from the sidebar on any page, so they stay out of every page's first load.
const SYSTEM_DIALOG_LOADERS: Record<
  SystemDialog,
  () => Promise<React.ComponentType<{ open: boolean; onOpenChange: (open: boolean) => void }>>
> = {
  "#settings": () =>
    import("@/components/layout/dialogs/settings/settings-dialog").then((m) => m.SettingsDialog),
  "#guidebook": () =>
    import("@/components/guidebook/guidebook-dialog").then((m) => m.GuidebookDialog),
  "#support": () =>
    import("@/components/layout/dialogs/support-dialog").then((m) => m.SupportDialog),
};
const loadAccountDialog = () =>
  import("@/components/layout/dialogs/account/account-dialog").then((m) => m.AccountDialog);

const SettingsDialog = dynamic(() =>
  SYSTEM_DIALOG_LOADERS["#settings"]().then((defaultComponent) => ({ default: defaultComponent })),
);
const AccountDialog = dynamic(() =>
  loadAccountDialog().then((defaultComponent) => ({ default: defaultComponent })),
);
const GuidebookDialog = dynamic(() =>
  SYSTEM_DIALOG_LOADERS["#guidebook"]().then((defaultComponent) => ({ default: defaultComponent })),
);
const SupportDialog = dynamic(() =>
  SYSTEM_DIALOG_LOADERS["#support"]().then((defaultComponent) => ({ default: defaultComponent })),
);

function preloadSystemDialog(url: string) {
  if (url in SYSTEM_DIALOG_LOADERS) {
    void SYSTEM_DIALOG_LOADERS[url as SystemDialog]();
  }
}

const SYSTEM_DIALOG_COMPONENTS: Record<
  SystemDialog,
  React.ComponentType<{ open: boolean; onOpenChange: (open: boolean) => void }>
> = {
  "#settings": SettingsDialog,
  "#guidebook": GuidebookDialog,
  "#support": SupportDialog,
};

export function AppSidebar() {
  const accountUser = useUserStore((state) => state.user);
  const openDialog = useShellDialogStore((state) => state.systemDialog);
  const openedSystemDialogs = useShellDialogStore((state) => state.openedSystemDialogs);
  const setOpenDialog = useShellDialogStore((state) => state.setSystemDialog);
  const [isAccountOpen, setIsAccountOpen] = React.useState(false);
  const [hasOpenedAccount, setHasOpenedAccount] = React.useState(false);
  const closeMobileSidebar = useCloseMobileSidebar();

  // The command menu can open another dialog while one is saving. The finished save then calls
  // the close it was given, which must not close the dialog opened since.
  const closeDialog = (open: boolean) => {
    if (!open && useShellDialogStore.getState().systemDialog === openDialog) setOpenDialog(null);
  };

  return (
    <>
      <Sidebar collapsible="icon">
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton size="lg" render={<Link href="/" />} onClick={closeMobileSidebar}>
                <BrandLogo size={32} alt="" className="size-8 shrink-0 rounded-md" />
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-semibold" translate="no">
                    Mesto
                  </span>
                  <span className="truncate text-xs text-muted-foreground">Automations</span>
                </div>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>
        <SidebarContent>
          <nav aria-label="Main" className="flex flex-1 flex-col">
            <NavGroup label="Operations" items={operationsNavItems} />
            <NavGroup label="Audit" items={auditNavItems} />
            <NavGroup label="Management" items={managementNavItems} />
            <NavGroup
              label="System"
              items={systemNavItems}
              className="mt-auto"
              onPreloadItem={preloadSystemDialog}
            />
          </nav>
        </SidebarContent>
        <SidebarFooter>
          {accountUser ? (
            <NavUser
              user={accountUser}
              onOpenAccount={() => {
                setHasOpenedAccount(true);
                setIsAccountOpen(true);
              }}
              onPreloadAccount={() => void loadAccountDialog()}
            />
          ) : null}
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>

      {SYSTEM_DIALOGS.map((key) => {
        const SystemDialogComponent = SYSTEM_DIALOG_COMPONENTS[key];
        const open = openDialog?.url === key;
        if (!open && !openedSystemDialogs[key]) return null;
        return (
          <DialogBoundary key={key} open={open} onOpenChange={closeDialog}>
            <SystemDialogComponent open={open} onOpenChange={closeDialog} />
          </DialogBoundary>
        );
      })}
      {accountUser && (hasOpenedAccount || isAccountOpen) && (
        <DialogBoundary open={isAccountOpen} onOpenChange={setIsAccountOpen}>
          <AccountDialog open={isAccountOpen} onOpenChange={setIsAccountOpen} />
        </DialogBoundary>
      )}
    </>
  );
}
