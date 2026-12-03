"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useRouter, usePathname } from "next/navigation";
import { setUnauthorizedHandler } from "@/lib/http";
import { ADMIN_PANEL_PATH } from "@/lib/admin-panel-path";
import { SsrUserContext, useUserStore } from "@/stores/use-user-store";
import { SsrFactoryContext, useFactoryStore } from "@/stores/use-factory-store";
import { useDataTableStore } from "@/stores/use-data-table-store";
import { useModeStore } from "@/stores/use-mode-store";
import { useFilterOptionsStore } from "@/stores/use-filter-options-store";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { AppBreadcrumb } from "@/components/layout/app-breadcrumb";
import { AppModeSwitcher } from "@/components/layout/app-mode-switcher";
import type { User } from "@/app/users/types";
import type { Factory } from "@/app/settings/types";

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

  // Sync SSR User & Factory into stores after mount without render-phase setState
  useEffect(() => {
    useUserStore.setState({ user: initialUser, isInitialized: true });
    useFactoryStore.setState({ factory: initialFactory, isInitialized: true });
  }, [initialUser, initialFactory]);

  // Load everything saved in the browser (table state, automatic/manual, filter lists)
  // before any page mounts, so nothing renders with defaults and then changes.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      useDataTableStore.persist.rehydrate(),
      useModeStore.persist.rehydrate(),
      useFilterOptionsStore.persist.rehydrate(),
    ]).then(() => {
      if (cancelled) return;
      // Lists cached under another factory's sign-in in this tab must not be shown.
      const cached = useFilterOptionsStore.getState();
      if (cached.factoryId !== null && cached.factoryId !== (initialFactory?.id ?? null)) {
        useFilterOptionsStore.setState({ centers: null, users: null, factoryId: null });
      }
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
    // Runs once: later factory changes are handled by the filter options store itself.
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

      useUserStore.getState().setUser(null);
      useFactoryStore.getState().setFactory(null);
      router.replace(`/login${nextParam}`);
    });

    return () => setUnauthorizedHandler(null);
  }, [router]);

  if (!ready) {
    return (
      <div
        className="flex h-screen w-screen flex-col items-center justify-center gap-5 bg-background px-4 select-none"
        aria-live="polite"
        aria-busy={true}
      >
        <div className="flex flex-col items-center gap-3">
          <Image
            src="/logo.png"
            alt="Mesto Logo"
            width={44}
            height={44}
            priority
            className="size-11 rounded-lg object-contain drop-shadow-xs dark:bg-[#f4efe4]/90 dark:p-1"
          />
          <div className="flex flex-col items-center gap-0.5">
            <span className="font-heading text-sm font-semibold tracking-tight text-foreground">
              Mesto
            </span>
            <span className="text-2xs text-muted-foreground">Automations Platform</span>
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-full border border-border/75 bg-card/80 px-3 py-1.5 text-xs font-medium text-muted-foreground shadow-2xs">
          <Spinner className="size-3.5 text-primary" />
          <span className="animate-pulse">Booting up...</span>
        </div>
      </div>
    );
  }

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
