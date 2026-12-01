import { appIcons } from "@/lib/icons";
import type { ComponentProps } from "react";
import type { HugeiconsIcon } from "@hugeicons/react";

export interface NavItem {
  title: string;
  url: string;
  icon: ComponentProps<typeof HugeiconsIcon>["icon"];
  description?: string;
}

export const operationsNavItems: NavItem[] = [
  {
    title: "Weighments",
    url: "/weighments",
    icon: appIcons.weighments,
    description: "Track weighbridge measurements, gross, tare, and net weights.",
  },
  {
    title: "Entries",
    url: "/entries",
    icon: appIcons.entries,
    description: "Raw scale readings, vehicle plates, and transit camera captures.",
  },
  {
    title: "Changelog",
    url: "/changelog",
    icon: appIcons.changelog,
    description: "Voids and plate corrections, with who made them and why.",
  },
];

export const managementNavItems: NavItem[] = [
  {
    title: "Centers",
    url: "/centers",
    icon: appIcons.centers,
    description: "Manage processing facilities and operational locations.",
  },
  {
    title: "Users",
    url: "/users",
    icon: appIcons.users,
    description: "Configure system operators, roles, and access credentials.",
  },
];

export const systemNavItems: NavItem[] = [
  {
    title: "Settings",
    url: "#settings",
    icon: appIcons.settings,
    description: "Platform preferences, system defaults, and configurations.",
  },
  {
    title: "Guidebook",
    url: "#guidebook",
    icon: appIcons.guidebook,
    description: "How to use Mesto, one topic at a time.",
  },
  {
    title: "Support",
    url: "#support",
    icon: appIcons.support,
    description: "Send a message to the Mesto team.",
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
