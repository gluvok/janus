import { appIcons } from "@/lib/icons";
import type { ComponentProps } from "react";
import type { HugeiconsIcon } from "@hugeicons/react";

export interface NavItem {
  title: string;
  url: string;
  icon: ComponentProps<typeof HugeiconsIcon>["icon"];
}

export const operationsNavItems: NavItem[] = [
  {
    title: "Weighments",
    url: "/weighments",
    icon: appIcons.weighments,
  },
  {
    title: "Entries",
    url: "/entries",
    icon: appIcons.entries,
  },
  {
    title: "Changelog",
    url: "/changelog",
    icon: appIcons.changelog,
  },
];

export const managementNavItems: NavItem[] = [
  {
    title: "Centers",
    url: "/centers",
    icon: appIcons.centers,
  },
  {
    title: "Users",
    url: "/users",
    icon: appIcons.users,
  },
];

export const systemNavItems: NavItem[] = [
  {
    title: "Settings",
    url: "#settings",
    icon: appIcons.settings,
  },
  {
    title: "Guidebook",
    url: "#guidebook",
    icon: appIcons.guidebook,
  },
  {
    title: "Support",
    url: "#support",
    icon: appIcons.support,
  },
];

const allNavItems: NavItem[] = [...operationsNavItems, ...managementNavItems, ...systemNavItems];

const routeTitleMap: Record<string, string> = allNavItems.reduce(
  (acc, item) => {
    acc[item.url] = item.title;
    return acc;
  },
  {
    "/": "Home",
    "/weighments/automatic": "Automatic Weighments",
    "/weighments/manual": "Manual Weighments",
    "/entries/automatic": "Automatic Entries",
    "/entries/manual": "Manual Entries",
    "/changelog/automatic": "Automatic Changelog",
    "/changelog/manual": "Manual Changelog",
  } as Record<string, string>,
);

export function getRouteTitle(pathname: string | null | undefined): string {
  if (!pathname) return "Home";
  return routeTitleMap[pathname] || "Home";
}
