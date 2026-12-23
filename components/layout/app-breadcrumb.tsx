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
  const page = (
    <BreadcrumbPage className="block truncate">{getRouteTitle(pathname)}</BreadcrumbPage>
  );

  return (
    <Breadcrumb className="min-w-0">
      <BreadcrumbList className="flex-nowrap">
        <BreadcrumbItem className="min-w-0">
          {/* The page's heading everywhere but Home, which greets the user with its own. */}
          {pathname === "/" ? page : <h1 className="min-w-0">{page}</h1>}
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}
