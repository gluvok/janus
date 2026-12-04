"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { setUnauthorizedHandler } from "@/lib/http";
import { SsrUserContext, userStore } from "@/stores/use-user-store";
import { SsrFactoryContext, factoryStore } from "@/stores/use-factory-store";
import { useDataTableStore } from "@/stores/data-table";
import { useModeStore } from "@/stores/use-mode-store";
import { BootSplash } from "@/components/app-shell/boot-splash";
import { toast } from "@/components/ui/toast";
import type { User } from "@/lib/schemas/users";
import type { Factory } from "@/lib/schemas/factory";

interface BootingScreenProps {
  initialUser: User | null;
  initialFactory: Factory | null;
  children: React.ReactNode;
}

export function BootingScreen({ initialUser, initialFactory, children }: BootingScreenProps) {
  const router = useRouter();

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
      <SsrFactoryContext.Provider value={initialFactory}>{children}</SsrFactoryContext.Provider>
    </SsrUserContext.Provider>
  );
}
