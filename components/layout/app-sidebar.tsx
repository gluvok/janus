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
  isSystemDialog,
  SYSTEM_DIALOGS,
  useShellDialogStore,
  type SystemDialog,
} from "@/stores/use-shell-dialog-store";
import { BrandLogo } from "@/components/app-shell/brand-logo";
import { DialogBoundary } from "@/components/app-shell/dialog-boundary";
import { LazyDialog } from "@/components/app-shell/lazy-dialog";
import { useRetainedDialog } from "@/hooks/use-retained-dialog";

type DialogComponent = React.ComponentType<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
}>;

/** Opened from the sidebar on any page, so its code stays out of every page's first load. */
const lazyDialog = (load: () => Promise<DialogComponent>) => ({ load, Component: dynamic(load) });

const SYSTEM_DIALOG_CODE: Record<SystemDialog, ReturnType<typeof lazyDialog>> = {
  "#settings": lazyDialog(() =>
    import("@/components/layout/dialogs/settings/settings-dialog").then((m) => m.SettingsDialog),
  ),
  "#guidebook": lazyDialog(() =>
    import("@/components/guidebook/guidebook-dialog").then((m) => m.GuidebookDialog),
  ),
  "#support": lazyDialog(() =>
    import("@/components/layout/dialogs/support-dialog").then((m) => m.SupportDialog),
  ),
};
const accountDialogCode = lazyDialog(() =>
  import("@/components/layout/dialogs/account/account-dialog").then((m) => m.AccountDialog),
);

function preloadSystemDialog(url: string) {
  if (isSystemDialog(url)) void SYSTEM_DIALOG_CODE[url].load();
}

export function AppSidebar() {
  const accountUser = useUserStore((state) => state.user);
  const openDialog = useShellDialogStore((state) => state.systemDialog);
  const openedSystemDialogs = useShellDialogStore((state) => state.openedSystemDialogs);
  const setOpenDialog = useShellDialogStore((state) => state.setSystemDialog);
  const accountDialog = useRetainedDialog<true>();
  const closeMobileSidebar = useCloseMobileSidebar();

  // These dialogs share one slot. A save that finishes after another took it calls the close it
  // was given, which must not close the dialog opened since.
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
              onOpenAccount={() => accountDialog.show(true)}
              onPreloadAccount={() => void accountDialogCode.load()}
            />
          ) : null}
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>

      {SYSTEM_DIALOGS.map((key) => {
        if (!openedSystemDialogs[key]) return null;
        const { Component } = SYSTEM_DIALOG_CODE[key];
        const open = openDialog?.url === key;
        return (
          <DialogBoundary key={key} open={open} onOpenChange={closeDialog}>
            <Component open={open} onOpenChange={closeDialog} />
          </DialogBoundary>
        );
      })}
      {accountUser ? (
        <LazyDialog dialog={accountDialog}>
          {(dialogProps) => <accountDialogCode.Component {...dialogProps} />}
        </LazyDialog>
      ) : null}
    </>
  );
}
