"use client";

import { usePathname } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
} from "@/components/ui/breadcrumb";
import { getRouteIcon, getRouteTitle } from "@/lib/navigation";

export function AppBreadcrumb() {
  const pathname = usePathname();
  const title = getRouteTitle(pathname);

  const icon = getRouteIcon(pathname);

  return (
    <Breadcrumb className="min-w-0">
      <BreadcrumbList className="flex-nowrap">
        <BreadcrumbItem className="min-w-0 gap-2">
          {icon && (
            <HugeiconsIcon
              icon={icon}
              aria-hidden="true"
              className="size-4 shrink-0 text-muted-foreground"
            />
          )}
          <BreadcrumbPage className="truncate">{title}</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}
