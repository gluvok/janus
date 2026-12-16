import { useQuery } from "@tanstack/react-query";
import { useShared } from "@void/react";
import { useEffect, useState } from "react";
import { fetch } from "void/client";

import { BootSplash } from "@/components/app-shell/boot-splash";
import {
  SidebarDefaultProvider,
  sidebarOpenFromCookie,
} from "@/components/app-shell/sidebar-default";
import { factoryStore } from "@/stores/use-factory-store";
import { userStore } from "@/stores/use-user-store";

const FACTORY_QUERY_KEY = ["factory"] as const;

/**
 * Holds the page back until the signed-in user's factory is loaded, so no page mounts with an
 * empty store. Saved table, mode and range state needs no wait: those stores read the browser
 * storage when they are created (pages render only in the browser).
 */
export function BootingScreen({ children }: { children: React.ReactNode }) {
  const { user } = useShared();

  // The guard middleware shares the user; the stores feed everything outside React's props.
  useEffect(() => {
    userStore.getState().setUser(user);
  }, [user]);

  const factory = useQuery({
    queryKey: FACTORY_QUERY_KEY,
    queryFn: async ({ signal }) => {
      const { data } = await fetch("/api/factories", { retry: 0, signal });
      // Set before the query settles, so a page that mounts next already finds it.
      factoryStore.getState().setFactory(data);
      return data;
    },
    // Already in the factory store; a later change (the settings dialog) updates it there.
    staleTime: Infinity,
  });

  // Read once: the sidebar only takes its default when it mounts.
  const [sidebarOpen] = useState(() =>
    typeof document === "undefined" ? true : sidebarOpenFromCookie(document.cookie),
  );

  // A failed load (a 401 sends the user to login in the query client) still shows the app, with
  // no factory in the store.
  if (factory.isPending) return <BootSplash />;

  return <SidebarDefaultProvider open={sidebarOpen}>{children}</SidebarDefaultProvider>;
}
