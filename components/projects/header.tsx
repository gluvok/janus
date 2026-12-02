/**
 * @file components/projects/header.tsx
 * @description Header component for project/table view pages.
 * Displays the current page in the breadcrumb and the sidebar toggle button.
 */

import * as React from "react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
} from "@/components/ui/breadcrumb";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";

interface ProjectHeaderProps {
  projectSlug: string;
  projectName: string;
  Icon: React.ComponentType<{ className?: string }>;
}

/**
 * ProjectHeader Component
 * Renders the top navigation bar for dynamic tables with the current page name and icon.
 */
export function ProjectHeader({ projectSlug, projectName, Icon }: ProjectHeaderProps) {
  return (
    <header className="flex h-16 shrink-0 items-center gap-2 border-b">
      <div className="flex items-center gap-2 px-4">
        <SidebarTrigger id={`sidebar-trigger-${projectSlug}`} className="-ml-1" />
        <Separator
          orientation="vertical"
          className="mr-2 data-vertical:h-4 data-vertical:self-auto"
        />
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbPage className="flex items-center gap-1.5 font-medium">
                <Icon className="h-3.5 w-3.5" />
                {projectName}
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </div>
    </header>
  );
}
