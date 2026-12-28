"use client";

import type { AppIcon } from "@/lib/icons";
import { usePathname } from "next/navigation";
import { CpuIcon, UserEdit01Icon } from "@hugeicons/core-free-icons";
import { getRouteTitle, modeEntityForPath } from "@/lib/navigation";
import type { OperationalMode } from "@/lib/rbac";
import { useModeStore } from "@/stores/use-mode-store";
import { SegmentedToggle } from "./segmented-toggle";

const MODE_OPTIONS: Array<{
  value: OperationalMode;
  label: React.ReactNode;
  icon: AppIcon;
}> = [
  {
    value: "automatic",
    // Phones show the icons alone, to leave the header room for the search.
    label: <span className="max-md:sr-only">Automatic</span>,
    icon: CpuIcon,
  },
  {
    value: "manual",
    label: <span className="max-md:sr-only">Manual</span>,
    icon: UserEdit01Icon,
  },
];

export function AppModeSwitcher() {
  const pathname = usePathname();
  const entity = modeEntityForPath(pathname);
  const currentMode = useModeStore((state) => (entity ? state.modes[entity] : "automatic"));
  const setMode = useModeStore((state) => state.setMode);

  if (!entity) {
    return null;
  }

  return (
    <SegmentedToggle
      value={currentMode}
      onValueChange={(mode) => setMode(entity, mode)}
      options={MODE_OPTIONS}
      ariaLabel={`${getRouteTitle(pathname)} mode`}
      itemClassName="max-md:size-8 max-md:p-0"
    />
  );
}
