"use client";

import { usePathname } from "next/navigation";
import { InkStroke } from "@/components/app-shell/ink";
import { getRouteTitle } from "@/lib/navigation";
import type { ModeEntity } from "@/stores/use-mode-store";

const MODE_ENTITY_TITLES: Record<ModeEntity, string> = {
  entries: "Entries",
  weighments: "Weighments",
  changelog: "Changelog",
};

export function parseModeRoute(
  pathname: string | null | undefined,
): { entity: ModeEntity; title: string } | null {
  const entity = pathname?.slice(1);
  if (entity !== "entries" && entity !== "weighments" && entity !== "changelog") {
    return null;
  }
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
