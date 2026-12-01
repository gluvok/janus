"use client";

import { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { setUnauthorizedHandler } from "@/lib/http";
import { SsrUserContext, useUserStore } from "@/stores/use-user-store";
import { SsrFactoryContext, useFactoryStore } from "@/stores/use-factory-store";
import { toast } from "@/components/ui/toast";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { AppSidebar, AppBreadcrumb, AppHeaderControls, AppModeSwitcher } from "@/components/layout";
import type { User } from "@/app/users/types";
import type { Factory } from "@/app/settings/types";

export interface BootingScreenProps {
  initialUser: User | null;
  initialFactory: Factory | null;
  defaultOpen: boolean;
  children: React.ReactNode;
}

export function BootingScreen({
  initialUser,
  initialFactory,
  defaultOpen,
  children,
}: BootingScreenProps) {
  const router = useRouter();
  const pathname = usePathname();

  // 1. Sync SSR User & Factory into stores after mount without render-phase setState
  useEffect(() => {
    useUserStore.setState({ user: initialUser, isInitialized: true });
    useFactoryStore.setState({ factory: initialFactory, isInitialized: true });
  }, [initialUser, initialFactory]);

  // 2. An expired session sends the user to the login page, keeping where they were.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      const { pathname: path, search } = window.location;
      if (path.startsWith("/login")) return;

      toast.add({
        type: "error",
        title: "Session Expired",
        description: "Your session has expired. Please log in again.",
      });

      const target = `${path}${search}`;
      const nextParam = target !== "/" ? `?next=${encodeURIComponent(target)}` : "";

      useUserStore.getState().setUser(null);
      useFactoryStore.getState().setFactory(null);
      router.replace(`/login${nextParam}`);
    });

    return () => setUnauthorizedHandler(null);
  }, [router]);

  return (
    <SsrUserContext.Provider value={initialUser}>
      <SsrFactoryContext.Provider value={initialFactory}>
        {pathname === "/login" ? (
          <main className="size-full">{children}</main>
        ) : (
          <SidebarProvider defaultOpen={defaultOpen} className="h-full">
            <AppSidebar />
            <SidebarInset className="min-w-0 h-svh max-h-svh flex flex-col">
              <header className="grid h-16 shrink-0 grid-cols-[auto_1fr_auto] md:grid-cols-[1fr_auto_1fr] items-center gap-2 border-b border-border/75 bg-background/85 backdrop-blur-xs px-3 sm:px-4 transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-16">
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
                <div className="col-start-3 justify-self-end">
                  <AppHeaderControls />
                </div>
              </header>
              <div className="flex flex-1 flex-col gap-2.5 sm:gap-3.5 p-2.5 sm:p-4 md:px-6 md:py-4 min-w-0 min-h-0 overflow-hidden">
                {children}
              </div>
            </SidebarInset>
          </SidebarProvider>
        )}
      </SsrFactoryContext.Provider>
    </SsrUserContext.Provider>
  );
}
