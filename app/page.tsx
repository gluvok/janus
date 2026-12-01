"use client";

import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import { Enso, InkStroke } from "@/components/ink";
import { operationsNavItems, managementNavItems } from "@/lib/navigation";
import { useFactoryStore } from "@/stores/use-factory-store";
import { useUserStore } from "@/stores/use-user-store";
import { canAccessRoute } from "@/lib/rbac";
import { ActivitySummary } from "./activity-summary";
import { LatestWeighments } from "./latest-weighments";

const moduleLinks = [...operationsNavItems, ...managementNavItems];

export default function Home() {
  const factory = useFactoryStore((state) => state.factory);
  const userRole = useUserStore((state) => state.user?.role);

  if (!factory) {
    return null;
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-1 sm:p-2">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 py-2 sm:py-4">
        <header className="flex items-center gap-4">
          <Enso className="size-14 shrink-0 sm:size-16" />
          <div className="flex min-w-0 flex-col gap-1.5">
            <h1 className="font-heading text-2xl font-bold tracking-tight wrap-break-word text-foreground">
              {factory.name}
            </h1>
            <InkStroke className="w-28 text-primary" />
            <p className="text-xs text-muted-foreground">
              Vehicles in and out across your weighbridges.
            </p>
          </div>
        </header>

        <ActivitySummary />

        <LatestWeighments />

        <nav aria-labelledby="modules-heading" className="flex flex-col">
          <h2
            id="modules-heading"
            className="border-b-2 border-foreground pb-1.5 font-heading text-sm font-semibold text-foreground"
          >
            Go to
          </h2>
          <ul className="grid grid-cols-1 gap-x-8 sm:grid-cols-2">
            {moduleLinks
              .filter((item) => canAccessRoute(userRole, item.url))
              .map((item) => (
                <li key={item.url} className="border-b border-border/75">
                  <Link
                    href={item.url}
                    className="group flex items-start gap-3 rounded-sm py-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <HugeiconsIcon
                      icon={item.icon}
                      className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary"
                    />
                    <span className="flex min-w-0 flex-col">
                      <span className="text-sm font-medium text-foreground transition-colors group-hover:text-primary">
                        {item.title}
                      </span>
                      <span className="text-xs text-muted-foreground">{item.description}</span>
                    </span>
                  </Link>
                </li>
              ))}
          </ul>
        </nav>
      </div>
    </div>
  );
}
