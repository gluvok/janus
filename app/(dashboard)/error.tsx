"use client";

import type { ComponentProps } from "react";
import { usePathname } from "next/navigation";
import ErrorPage from "../error";

/**
 * The same page as the root one, but inside the dashboard: the sidebar, header, and command menu
 * stay usable when a page fails.
 */
export default function DashboardErrorPage(props: ComponentProps<typeof ErrorPage>) {
  const pathname = usePathname();
  return <ErrorPage {...props} as="div" heading={pathname === "/" ? "h1" : "h2"} />;
}
