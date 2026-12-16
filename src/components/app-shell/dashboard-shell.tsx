import * as React from "react";
import { useRouter } from "@void/react";
import { ErrorBoundary } from "react-error-boundary";

import { PageErrorFallback } from "@/components/app-shell/page-error-fallback";
import { useSidebarDefaultOpen } from "@/components/app-shell/sidebar-default";
import { AppBreadcrumb } from "@/components/layout/app-breadcrumb";
import { AppModeSwitcher } from "@/components/layout/app-mode-switcher";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { CommandMenu } from "@/components/layout/command-menu";
import { HeaderSearchSlotProvider } from "@/components/layout/header-search-slot";
import { Separator } from "@/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { usePrefetchFilterOptions } from "@/hooks/use-filter-options";

/** The sidebar and header around every dashboard page. */
export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = useRouter().path;
  const defaultOpen = useSidebarDefaultOpen();
  const [searchSlot, setSearchSlot] = React.useState<HTMLDivElement | null>(null);
  usePrefetchFilterOptions();
  return (
    <SidebarProvider defaultOpen={defaultOpen} className="h-full">
      <AppSidebar />
      <SidebarInset className="min-w-0 h-svh max-h-svh flex flex-col">
        <header className="grid h-16 shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 border-b border-border/75 chrome-translucent bg-background/85 backdrop-blur-xs px-3 sm:px-4 transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12">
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
            {/* Table pages put their search here; see HeaderSearch. */}
            <div ref={setSearchSlot} className="hidden w-full max-w-xs min-w-0 md:flex" />
          </div>
        </header>
        <HeaderSearchSlotProvider value={searchSlot}>
          {/* No bottom padding: pages end their own content, so the table's last row of controls sits as
              far off the bottom as the sidebar's user button. */}
          <div className="flex flex-1 flex-col gap-2.5 sm:gap-3.5 px-2.5 pt-2.5 sm:px-4 sm:pt-4 md:px-6 min-w-0 min-h-0 overflow-hidden">
            {/* Keeps the sidebar, header and command menu usable when a page fails to draw. */}
            <ErrorBoundary
              resetKeys={[pathname]}
              fallbackRender={({ resetErrorBoundary }) => (
                <PageErrorFallback onRetry={resetErrorBoundary} />
              )}
            >
              {children}
            </ErrorBoundary>
          </div>
        </HeaderSearchSlotProvider>
      </SidebarInset>
      <CommandMenu />
    </SidebarProvider>
  );
}
