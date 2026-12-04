"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { setUnauthorizedHandler } from "@/lib/http";
import { userStore } from "@/stores/use-user-store";
import { factoryStore } from "@/stores/use-factory-store";
import { toast } from "@/components/ui/toast";

/** An expired session sends the user to the login page, keeping where they were. */
export function UnauthorizedRedirect() {
  const router = useRouter();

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

  return null;
}
