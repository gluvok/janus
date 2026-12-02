/**
 * @file components/projects/title.tsx
 * @description Heading component displayed at the top of each project dashboard.
 */

import * as React from "react";

import { LayoutDashboard } from "lucide-react";
import { PROJECTS, PROJECT_REGISTRY } from "@/lib/projects";
import { cn } from "@/lib/utils";

interface ProjectTitleProps {
  projectName: string;
  Icon?: React.ComponentType<{ className?: string }>;
  projectSlug?: string;
  desc?: string;
  actions?: React.ReactNode;
}

/**
 * ProjectTitle Component
 * Renders the main page header name, icon, and dynamic metadata descriptive subtitle.
 */
export function ProjectTitle({
  projectName,
  Icon: CustomIcon,
  projectSlug,
  desc,
  actions,
}: ProjectTitleProps) {
  const projectConfig = projectSlug ? PROJECT_REGISTRY[projectSlug] : undefined;
  const projectMeta = PROJECTS.find(
    (p) => (projectSlug && p.slug === projectSlug) || p.name === projectName,
  );
  const Icon = CustomIcon || projectConfig?.icon || projectMeta?.icon || LayoutDashboard;
  const description =
    desc ||
    projectConfig?.desc ||
    projectMeta?.desc ||
    `Manage the directory of ${projectName.toLowerCase()}, edit records, and configure settings.`;

  const theme = projectMeta?.theme;
  const iconColor = theme?.iconColor || "text-primary";
  const badgeBg = theme?.badgeBg || "bg-primary/10";
  const badgeBorder = theme?.badgeBorder || "border-primary/20";

  return (
    <div className="flex items-center justify-between gap-3 mb-6">
      <div className="flex items-center gap-3 min-w-0">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight flex items-center gap-2.5 text-foreground shrink-0">
          <div
            className={cn(
              "p-1.5 rounded-lg border shrink-0 flex items-center justify-center shadow-2xs",
              badgeBg,
              badgeBorder,
              iconColor,
            )}
          >
            <Icon className="h-5 w-5" />
          </div>
          <span>{projectName}</span>
        </h1>
        <p className="hidden sm:block truncate text-sm text-muted-foreground">{description}</p>
      </div>
      {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}
