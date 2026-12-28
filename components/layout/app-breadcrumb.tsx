"use client";

import { usePathname } from "next/navigation";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
} from "@/components/ui/breadcrumb";
import { getRouteTitle } from "@/lib/navigation";

export function AppBreadcrumb() {
  const pathname = usePathname();
  const title = getRouteTitle(pathname);

  return (
    <Breadcrumb className="min-w-0">
      <BreadcrumbList className="flex-nowrap">
        <BreadcrumbItem className="min-w-0">
          {/* The page’s heading everywhere but Home, which greets the user with its own. */}
          {pathname === "/" ? (
            <BreadcrumbPage className="block truncate">{title}</BreadcrumbPage>
          ) : (
            <h1 className="block min-w-0 truncate font-normal text-foreground">{title}</h1>
          )}
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}
