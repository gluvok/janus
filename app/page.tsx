"use client";

import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import { Enso, InkStroke } from "@/components/ink";
import { operationsNavItems, managementNavItems, type NavItem } from "@/lib/navigation";
import { useFactoryStore } from "@/stores/use-factory-store";
import { useUserStore } from "@/stores/use-user-store";
import { canAccessRoute } from "@/lib/rbac";
import { ActivitySummary } from "./activity-summary";

/** A group's heading with its pages linked on the same line, so the group costs one row. */
function GroupHeading({ id, title, items }: { id: string; title: string; items: NavItem[] }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
      <h2 id={id} className="font-heading text-sm font-semibold text-foreground">
        {title}
      </h2>
      <nav aria-label={`${title} pages`}>
        <ul className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {items.map((item) => (
            <li key={item.url}>
              <Link
                href={item.url}
                title={item.description}
                className="flex items-center gap-1.5 rounded-sm text-xs font-medium text-muted-foreground outline-none transition-colors hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
              >
                <HugeiconsIcon icon={item.icon} className="size-3.5 shrink-0" />
                {item.title}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

export default function Home() {
  const factory = useFactoryStore((state) => state.factory);
  const userRole = useUserStore((state) => state.user?.role);

  if (!factory) {
    return null;
  }

  const operationsItems = operationsNavItems.filter((item) => canAccessRoute(userRole, item.url));
  const managementItems = managementNavItems.filter((item) => canAccessRoute(userRole, item.url));

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-1 sm:p-2">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 py-2 sm:py-4">
        <header className="flex items-center gap-4">
          <Enso className="size-14 shrink-0 sm:size-16" />
          <div className="flex min-w-0 flex-col gap-1.5">
            <h1 className="font-heading text-2xl font-bold tracking-tight wrap-break-word text-foreground">
              {factory.name}
            </h1>
            <InkStroke className="w-28" />
            <p className="text-xs text-muted-foreground">
              Vehicles in and out across your weighbridges.
            </p>
          </div>
        </header>

        <section aria-labelledby="operations-heading" className="flex flex-col gap-4">
          <GroupHeading id="operations-heading" title="Operations" items={operationsItems} />
          <ActivitySummary />
        </section>

        {managementItems.length > 0 && (
          <section aria-labelledby="management-heading">
            <GroupHeading id="management-heading" title="Management" items={managementItems} />
          </section>
        )}
      </div>
    </div>
  );
}
