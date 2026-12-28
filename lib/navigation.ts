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

const routeTitleMap = new Map<string, string>(allNavItems.map((item) => [item.url, item.title]));

export function getRouteTitle(pathname: string | null | undefined): string {
  if (!pathname) return "Home";
  return routeTitleMap.get(pathname) ?? "Not Found";
}

/** Pages that are one table: every page in the sidebar's page groups. */
const TABLE_PATHS = new Set(
  [...operationsNavItems, ...auditNavItems, ...managementNavItems].map((item) => item.url),
);

export function hasTable(pathname: string): boolean {
  return TABLE_PATHS.has(pathname);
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
  return pathname && Object.hasOwn(MODE_ROUTES, pathname) ? MODE_ROUTES[pathname] : null;
}
