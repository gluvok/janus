import { createContext, useContext } from "react";

// The sidebar's own cookie (components/ui/sidebar.tsx writes it when it opens or closes).
const SIDEBAR_COOKIE_NAME = "sidebar_state";

/**
 * Whether the sidebar starts open, from a `document.cookie` string: closed only when the saved
 * cookie says `false`, open when there is none.
 */
export function sidebarOpenFromCookie(cookie: string): boolean {
  const saved = cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SIDEBAR_COOKIE_NAME}=`));
  return saved?.slice(SIDEBAR_COOKIE_NAME.length + 1) !== "false";
}

const SidebarDefaultContext = createContext(true);

export function SidebarDefaultProvider({
  open,
  children,
}: {
  open: boolean;
  children: React.ReactNode;
}) {
  return <SidebarDefaultContext value={open}>{children}</SidebarDefaultContext>;
}

/** Whether the sidebar starts open: the user's saved choice, or open when there is none. */
export function useSidebarDefaultOpen() {
  return useContext(SidebarDefaultContext);
}
