"use client";

import { usePathname } from "next/navigation";
import { InkStroke } from "@/components/app-shell/ink";
import { getRouteTitle } from "@/lib/navigation";
import type { ModeEntity } from "@/stores/use-mode-store";

const MODE_ENTITY_TITLES: Record<ModeEntity, string> = {
  dashboard: "Home",
  entries: "Entries",
  weighments: "Weighments",
  changelog: "Changelog",
};

/** Pages that show the Automatic/Manual switch, by exact path. */
const MODE_ROUTES: Record<string, ModeEntity> = {
  "/": "dashboard",
  "/entries": "entries",
  "/weighments": "weighments",
  "/changelog": "changelog",
};

export function parseModeRoute(
  pathname: string | null | undefined,
): { entity: ModeEntity; title: string } | null {
  const entity = pathname ? MODE_ROUTES[pathname] : undefined;
  if (!entity) return null;
  return { entity, title: MODE_ENTITY_TITLES[entity] };
}

export function AppBreadcrumb() {
  const pathname = usePathname();
  const modeRoute = parseModeRoute(pathname);
  const title = modeRoute ? modeRoute.title : getRouteTitle(pathname);

  return (
    <span className="flex min-w-0 flex-col">
      <span className="truncate text-sm font-medium">{title}</span>
      <InkStroke className="-mt-0.5 h-1.5 w-9" />
    </span>
  );
}
