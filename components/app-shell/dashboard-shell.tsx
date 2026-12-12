"use client";

import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { AppBreadcrumb } from "@/components/layout/app-breadcrumb";
import { AppModeSwitcher } from "@/components/layout/app-mode-switcher";
import { UserMenu } from "@/components/layout/nav-user";
import { useSidebarDefaultOpen } from "@/components/app-shell/sidebar-default";
import { usePrefetchFilterOptions } from "@/hooks/use-filter-options";

/** The sidebar and header around every dashboard page. */
export function DashboardShell({ children }: { children: React.ReactNode }) {
  const defaultOpen = useSidebarDefaultOpen();
  usePrefetchFilterOptions();
  return (
    <SidebarProvider defaultOpen={defaultOpen} className="h-full">
      <AppSidebar />
      <SidebarInset className="min-w-0 h-svh max-h-svh flex flex-col">
        <header className="grid h-16 shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 border-b border-border/75 chrome-translucent bg-background/85 backdrop-blur-xs px-3 sm:px-4 transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-16">
          <div className="flex min-w-0 items-center gap-2">
            <SidebarTrigger className="-ml-1 shrink-0" />
            <Separator
              orientation="vertical"
              className="mr-2 my-auto hidden shrink-0 data-vertical:h-4 sm:block"
            />
            <AppBreadcrumb />
          </div>
          {/* Its own cell even on pages without modes, so the menu stays in the right one. */}
          <div className="flex justify-center">
            <AppModeSwitcher />
          </div>
          <div className="flex justify-end">
            <UserMenu />
          </div>
        </header>
        <div className="flex flex-1 flex-col gap-2.5 sm:gap-3.5 p-2.5 sm:p-4 md:px-6 md:py-4 min-w-0 min-h-0 overflow-hidden">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
