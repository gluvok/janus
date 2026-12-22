import { appIcons, type AppIcon } from "@/lib/icons";
import type { ModeEntity } from "@/stores/use-mode-store";

export interface NavItem {
  title: string;
  url: string;
  icon: AppIcon;
}

export const homeNavItem: NavItem = { title: "Home", url: "/", icon: appIcons.home };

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
];

export const auditNavItems: NavItem[] = [
  {
    title: "Changes",
    url: "/changes",
    icon: appIcons.changes,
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

const allNavItems: NavItem[] = [
  homeNavItem,
  ...operationsNavItems,
  ...auditNavItems,
  ...managementNavItems,
  ...systemNavItems,
];

const routeTitleMap: Record<string, string> = Object.fromEntries(
  allNavItems.map((item) => [item.url, item.title] as const),
);

export function getRouteTitle(pathname: string | null | undefined): string {
  if (!pathname) return "Home";
  return routeTitleMap[pathname] || "Not Found";
}

const routeIconMap: Record<string, AppIcon> = Object.fromEntries(
  allNavItems.map((item) => [item.url, item.icon] as const),
);

/** The page's sidebar icon, or null for pages outside the nav (such as Not Found). */
export function getRouteIcon(pathname: string | null | undefined): AppIcon | null {
  return routeIconMap[pathname || "/"] ?? null;
}

/** Pages that show the Automatic/Manual switch, by exact path. */
const MODE_ROUTES: Record<string, ModeEntity> = {
  "/": "dashboard",
  "/entries": "entries",
  "/weighments": "weighments",
  "/changes": "changes",
};

/** Which saved mode the page at `pathname` follows, or null for pages without the switch. */
export function modeEntityForPath(pathname: string | null | undefined): ModeEntity | null {
  return (pathname && MODE_ROUTES[pathname]) || null;
}
