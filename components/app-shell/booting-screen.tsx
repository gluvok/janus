"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import { Notification03Icon } from "@hugeicons/core-free-icons";
import { setUnauthorizedHandler } from "@/lib/http";
import { ADMIN_PANEL_PATH } from "@/lib/auth/admin-panel-path";
import { SsrUserContext, userStore } from "@/stores/use-user-store";
import { SsrFactoryContext, factoryStore } from "@/stores/use-factory-store";
import { useDataTableStore } from "@/stores/data-table";
import { useModeStore } from "@/stores/use-mode-store";
import { BootSplash } from "@/components/app-shell/boot-splash";
import { toast } from "@/components/ui/toast";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { AppBreadcrumb } from "@/components/layout/app-breadcrumb";
import { AppModeSwitcher } from "@/components/layout/app-mode-switcher";
import type { User } from "@/lib/schemas/users";
import type { Factory } from "@/lib/schemas/factory";

interface BootingScreenProps {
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

  useEffect(() => {
    userStore.getState().setUser(initialUser);
    factoryStore.getState().setFactory(initialFactory);
  }, [initialUser, initialFactory]);

  // Load everything saved in the browser (table state, automatic/manual) before any page
  // mounts, so nothing renders with defaults and then changes.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      useDataTableStore.persist.rehydrate(),
      useModeStore.persist.rehydrate(),
    ]).then(() => {
      if (!cancelled) setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // An expired session sends the user to the login page, keeping where they were.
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

      userStore.getState().setUser(null);
      factoryStore.getState().setFactory(null);
      router.replace(`/login${nextParam}`);
    });

    return () => setUnauthorizedHandler(null);
  }, [router]);

  if (!ready) return <BootSplash />;

  return (
    <SsrUserContext.Provider value={initialUser}>
      <SsrFactoryContext.Provider value={initialFactory}>
        {pathname === "/login" || pathname === ADMIN_PANEL_PATH ? (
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
        )}
      </SsrFactoryContext.Provider>
    </SsrUserContext.Provider>
  );
}
