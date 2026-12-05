"use client";

import { createContext, useContext } from "react";

// Read from the sidebar cookie by the root layout, which is already waiting on the session.
// A dashboard layout that read it itself would need its own loading boundary, and that boundary
// showed the boot splash a second time when arriving from the login page.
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
