import { appIcons, type AppIcon } from "@/lib/icons";

export interface NavItem {
  title: string;
  url: string;
  icon: AppIcon;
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
];

export const auditNavItems: NavItem[] = [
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

const allNavItems: NavItem[] = [
  ...operationsNavItems,
  ...auditNavItems,
  ...managementNavItems,
  ...systemNavItems,
];

const routeTitleMap: Record<string, string> = allNavItems.reduce(
  (acc, item) => {
    acc[item.url] = item.title;
    return acc;
  },
  {
    "/": "Home",
  } as Record<string, string>,
);

export function getRouteTitle(pathname: string | null | undefined): string {
  if (!pathname) return "Home";
  return routeTitleMap[pathname] || "Not Found";
}

const routeIconMap: Record<string, AppIcon> = Object.fromEntries([
  ["/", appIcons.home],
  ...allNavItems.map((item) => [item.url, item.icon] as const),
]);

/** The page's sidebar icon, or null for pages outside the nav (such as Not Found). */
export function getRouteIcon(pathname: string | null | undefined): AppIcon | null {
  return routeIconMap[pathname || "/"] ?? null;
}
