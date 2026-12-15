"use client";

import { usePathname } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
} from "@/components/ui/breadcrumb";
import { getRouteIcon, getRouteTitle } from "@/lib/navigation";
import type { ModeEntity } from "@/stores/use-mode-store";

/** Pages that show the Automatic/Manual switch, by exact path. */
const MODE_ROUTES: Record<string, ModeEntity> = {
  "/": "dashboard",
  "/entries": "entries",
  "/weighments": "weighments",
  "/changes": "changes",
};

export function parseModeRoute(pathname: string | null | undefined): { entity: ModeEntity } | null {
  const entity = pathname ? MODE_ROUTES[pathname] : undefined;
  return entity ? { entity } : null;
}

export function AppBreadcrumb() {
  const pathname = usePathname();
  const title = getRouteTitle(pathname);

  const icon = getRouteIcon(pathname);

  return (
    <Breadcrumb className="min-w-0">
      <BreadcrumbList className="flex-nowrap">
        <BreadcrumbItem className="min-w-0 gap-2">
          {icon && (
            <HugeiconsIcon
              icon={icon}
              aria-hidden="true"
              className="size-4 shrink-0 text-muted-foreground"
            />
          )}
          <BreadcrumbPage className="truncate">{title}</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}
