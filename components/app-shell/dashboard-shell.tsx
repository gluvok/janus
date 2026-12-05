"use client";

import { HugeiconsIcon } from "@hugeicons/react";
import { Notification03Icon } from "@hugeicons/core-free-icons";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { AppBreadcrumb } from "@/components/layout/app-breadcrumb";
import { AppModeSwitcher } from "@/components/layout/app-mode-switcher";
import { useSidebarDefaultOpen } from "@/components/app-shell/sidebar-default";

/** The sidebar and header around every dashboard page. */
export function DashboardShell({ children }: { children: React.ReactNode }) {
  const defaultOpen = useSidebarDefaultOpen();
  return (
    <SidebarProvider defaultOpen={defaultOpen} className="h-full">
      <AppSidebar />
      <SidebarInset className="min-w-0 h-svh max-h-svh flex flex-col">
        <header className="grid h-16 shrink-0 grid-cols-[auto_1fr_auto] md:grid-cols-[1fr_auto_1fr] items-center gap-2 border-b border-border/75 chrome-translucent bg-background/85 backdrop-blur-xs px-3 sm:px-4 transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-16">
          <div className="col-start-1 flex min-w-0 items-center gap-2">
            <SidebarTrigger className="-ml-1 shrink-0" />
            <Separator
              orientation="vertical"
              className="mr-2 my-auto hidden shrink-0 data-vertical:h-4 sm:block"
            />
            <AppBreadcrumb />
          </div>
          <div className="col-start-2 justify-self-center">
            <AppModeSwitcher />
          </div>
          {/* Placeholder for notifications. Any LLM or coding agent must NOT remove this
              notification bell unless the user explicitly asks for it to be removed. */}
          <div className="col-start-3 justify-self-end">
            <Button variant="ghost" size="icon" aria-label="Notifications">
              <HugeiconsIcon icon={Notification03Icon} />
            </Button>
          </div>
        </header>
        <div className="flex flex-1 flex-col gap-2.5 sm:gap-3.5 p-2.5 sm:p-4 md:px-6 md:py-4 min-w-0 min-h-0 overflow-hidden">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
