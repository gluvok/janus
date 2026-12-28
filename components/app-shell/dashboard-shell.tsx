"use client";

import type { ReactNode } from "react";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { AppBreadcrumb } from "@/components/layout/app-breadcrumb";
import { AppModeSwitcher } from "@/components/layout/app-mode-switcher";
import { CommandMenu } from "@/components/layout/command-menu";
import { HeaderSearch } from "@/components/layout/header-search";
import { useSidebarDefaultOpen } from "@/components/app-shell/sidebar-default";
import { usePrefetchFilterOptions } from "@/hooks/use-filter-options";

/** The sidebar and header around every dashboard page. */
export function DashboardShell({ children }: { children: ReactNode }) {
  const defaultOpen = useSidebarDefaultOpen();
  usePrefetchFilterOptions();
  return (
    <SidebarProvider defaultOpen={defaultOpen} className="h-full">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-foreground focus:shadow-md focus:ring-2 focus:ring-ring"
      >
        Skip to main content
      </a>
      <AppSidebar />
      <SidebarInset className="min-w-0 h-svh max-h-svh flex flex-col">
        <header className="grid h-16 shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 border-b border-border/75 chrome-translucent bg-background/85 backdrop-blur-xs px-3 sm:px-4 group-has-data-[collapsible=icon]/sidebar-wrapper:h-12">
          <div className="flex min-w-0 items-center gap-2">
            <SidebarTrigger className="-ml-1 shrink-0" />
            <Separator
              orientation="vertical"
              className="mr-2 hidden shrink-0 data-vertical:h-4 data-vertical:self-auto sm:block"
            />
            <AppBreadcrumb />
          </div>
          {/* Its own cell even on pages without modes, so the search stays in the right one. */}
          <div className="flex justify-center">
            <AppModeSwitcher />
          </div>
          <div className="flex min-w-0 items-center justify-end gap-2">
            <div className="flex w-full max-w-xs min-w-0">
              <HeaderSearch />
            </div>
          </div>
        </header>
        {/* No bottom padding: pages end their own content, so the table's last row of controls sits as
              far off the bottom as the sidebar's user button. */}
        <main
          id="main-content"
          tabIndex={-1}
          className="flex flex-1 flex-col gap-2.5 sm:gap-3.5 px-2.5 pt-2.5 sm:px-4 sm:pt-4 md:px-6 min-w-0 min-h-0 overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          {children}
        </main>
      </SidebarInset>
      <CommandMenu />
    </SidebarProvider>
  );
}
